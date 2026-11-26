import { useCallback, useEffect, useReducer, useRef, useState } from 'react'
import { io } from 'socket.io-client'
import { payoutFor } from '@fairground/fairness'
import { api } from '../api/client.js'

const ROUND_RANK = { betting: 0, running: 1, crashed: 2 }
const BET_RANK = { active: 0, cashed_out: 1, lost: 1 }
const HISTORY_LIMIT = 50

const roundOrder = (round) => Date.parse(round?.bettingEndsAt) || 0

// round:crashed carries no bets. end-round settles any auto-cash-out strictly below the crash point
// (a late job may have missed it), so mirror that rule locally; everything else still active is lost.
// A real bet:cashedOut arriving afterwards has the same rank and overwrites this local settlement.
const settleOnCrash = (bet, crashPoint) => {
  if (!bet || bet.status !== 'active') return bet
  const auto = Number(bet.autoCashout)
  const point = Number(crashPoint)
  if (bet.autoCashout && Number.isFinite(auto) && Number.isFinite(point) && auto < point) {
    return { ...bet, status: 'cashed_out', cashoutMultiplier: auto, payout: payoutFor(Number(bet.amount), auto) }
  }
  return { ...bet, status: 'lost', payout: bet.payout ?? 0 }
}

// A settled bet never goes back to active, so replayed or late events cannot undo a cash-out.
const mergeBet = (existing, incoming) => {
  if (!existing) return incoming
  if ((BET_RANK[existing.status] ?? 0) > (BET_RANK[incoming.status] ?? 0)) return existing
  return { ...existing, ...incoming }
}

const withHistory = (history, round) => {
  if (round.status !== 'crashed' || round.crashPoint === null || round.crashPoint === undefined) return history
  if (history.some((h) => h.id === round.id)) return history
  return [{ id: round.id, crashPoint: round.crashPoint }, ...history].slice(0, HISTORY_LIMIT)
}

const initialState = { loaded: false, error: null, round: null, bets: [], myBet: null, history: [], settings: null }

function reducer (state, action) {
  switch (action.type) {
    case 'snapshot': {
      const { data, username } = action
      const round = data.round || null
      const crashed = round?.status === 'crashed'
      let bets = Array.isArray(data.bets) ? data.bets : []
      if (crashed) bets = bets.map((b) => settleOnCrash(b, round.crashPoint))
      let myBet = data.myBet || (username ? bets.find((b) => b.username === username) : null) || null
      if (myBet && round && myBet.roundId !== round.id) myBet = null
      if (crashed) myBet = settleOnCrash(myBet, round.crashPoint)
      return {
        loaded: true,
        error: null,
        round,
        bets,
        myBet,
        history: Array.isArray(data.history) ? data.history.slice(0, HISTORY_LIMIT) : [],
        settings: data.settings || state.settings
      }
    }

    case 'round': {
      const incoming = action.round
      if (!incoming) return state
      const current = state.round
      const history = withHistory(state.history, incoming)

      if (current && incoming.id === current.id) {
        if ((ROUND_RANK[incoming.status] ?? 0) < (ROUND_RANK[current.status] ?? 0)) return { ...state, history }
        const round = { ...current, ...incoming }
        if (round.status === 'crashed') {
          const settle = (b) => settleOnCrash(b, round.crashPoint)
          return { ...state, round, history, bets: state.bets.map(settle), myBet: settle(state.myBet) }
        }
        return { ...state, round, history }
      }

      if (current && roundOrder(incoming) <= roundOrder(current)) return { ...state, history }
      return { ...state, round: incoming, history, bets: [], myBet: null }
    }

    case 'bet': {
      const { bet, username, mine } = action
      if (!bet || !state.round || bet.roundId !== state.round.id) return state
      const crashed = state.round.status === 'crashed'
      const index = state.bets.findIndex((b) => b.id === bet.id)
      let merged = mergeBet(index >= 0 ? state.bets[index] : null, bet)
      if (crashed) merged = settleOnCrash(merged, state.round.crashPoint)
      const bets = index >= 0 ? state.bets.map((b, i) => (i === index ? merged : b)) : [...state.bets, merged]
      const isMine = mine || (username && bet.username === username) || (state.myBet && state.myBet.id === bet.id)
      const myBet = isMine ? mergeBet(state.myBet && state.myBet.id === bet.id ? state.myBet : null, merged) : state.myBet
      return { ...state, bets, myBet }
    }

    case 'error':
      return { ...state, error: action.error }

    default:
      return state
  }
}

/**
 * Owns the /crash socket for as long as the Surge screen is mounted.
 * Events that arrive while a /crash/state snapshot is in flight are buffered and replayed on
 * top of it; the reducer's ordering guards make that replay idempotent.
 */
export function useCrashGame ({ token, username }) {
  const [state, dispatch] = useReducer(reducer, initialState)
  const [connected, setConnected] = useState(false)
  const offsetRef = useRef(0)
  const usernameRef = useRef(username)
  const fetchingRef = useRef(false)
  const bufferRef = useRef([])
  const seqRef = useRef(0)

  useEffect(() => { usernameRef.current = username }, [username])

  const noteServerTime = useCallback((serverTime) => {
    if (typeof serverTime === 'number' && Number.isFinite(serverTime)) offsetRef.current = serverTime - Date.now()
  }, [])

  const deliver = useCallback((action) => {
    if (fetchingRef.current) bufferRef.current.push(action)
    else dispatch(action)
  }, [])

  const flushBuffer = useCallback(() => {
    const buffered = bufferRef.current
    bufferRef.current = []
    for (const action of buffered) dispatch(action)
  }, [])

  const refresh = useCallback(async () => {
    const seq = ++seqRef.current
    fetchingRef.current = true
    try {
      const data = await api.crashState()
      if (seq !== seqRef.current) return
      noteServerTime(data.serverTime)
      dispatch({ type: 'snapshot', data, username: usernameRef.current })
    } catch (error) {
      if (seq !== seqRef.current) return
      dispatch({ type: 'error', error })
    } finally {
      if (seq === seqRef.current) {
        fetchingRef.current = false
        flushBuffer()
      }
    }
  }, [flushBuffer, noteServerTime])

  useEffect(() => {
    const socket = io('/crash')
    const onConnect = () => {
      setConnected(true)
      refresh()
    }
    const onDisconnect = () => setConnected(false)
    const onRound = (payload) => {
      if (!payload) return
      noteServerTime(payload.serverTime)
      deliver({ type: 'round', round: payload.round })
    }
    const onBet = (payload) => {
      if (!payload) return
      noteServerTime(payload.serverTime)
      deliver({ type: 'bet', bet: payload.bet, username: usernameRef.current })
    }

    socket.on('connect', onConnect)
    socket.on('disconnect', onDisconnect)
    socket.on('connect_error', onDisconnect)
    socket.on('round:betting', onRound)
    socket.on('round:running', onRound)
    socket.on('round:crashed', onRound)
    socket.on('bet:placed', onBet)
    socket.on('bet:cashedOut', onBet)

    return () => {
      socket.off('connect', onConnect)
      socket.off('disconnect', onDisconnect)
      socket.off('connect_error', onDisconnect)
      socket.off('round:betting', onRound)
      socket.off('round:running', onRound)
      socket.off('round:crashed', onRound)
      socket.off('bet:placed', onBet)
      socket.off('bet:cashedOut', onBet)
      socket.disconnect()
    }
  }, [deliver, noteServerTime, refresh])

  // myBet depends on who is asking, so a login or logout needs a fresh snapshot.
  useEffect(() => {
    refresh()
  }, [token, refresh])

  const applyMyBet = useCallback((bet) => {
    deliver({ type: 'bet', bet, username: usernameRef.current, mine: true })
  }, [deliver])

  return { ...state, connected, offsetRef, refresh, applyMyBet }
}
