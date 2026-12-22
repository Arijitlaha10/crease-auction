import { useEffect, useRef, useState } from 'react'
import {
  Activity, ArrowDownToLine, BadgeIndianRupee, Check, ChevronDown,
  CircleHelp, Clock3, Copy, Crown, Eye, Gavel, History, LayoutDashboard,
  Link2, LogOut, Menu, MoreHorizontal, Pencil, Plus, Search,
  Settings2, ShieldCheck, Shuffle, Sparkles, Trophy, Undo2,
  Users, Wallet, X, Redo2,
} from 'lucide-react'
import {
  cloudConfigured, createCloudAuction, getCloudAuction, getCloudSession, listenToAuction,
  signIn, signOut, signUp, updateCloudAuction,
} from './lib/cloud'
import './App.css'

type PlayerStatus = 'available' | 'live' | 'sold' | 'unsold'
type Team = { id: string; name: string; short: string; color: string; budget: number }
type Player = {
  id: string; name: string; country: string; role: string; category: string
  basePrice: number; maxPrice: number; image: string; status: PlayerStatus
  currentBid: number; bidTeamId: string | null; soldPrice: number | null; soldTeamId: string | null
}
type Auction = {
  name: string; season: string; purse: number; teams: Team[]; players: Player[]
  currentPlayerId: string | null; increments: number[]
}
type Tab = 'Live auction' | 'Players' | 'Teams' | 'Results'

const STORAGE_KEY = 'crease-auction-v1'
const colors = ['#e7b648', '#6d8ad4', '#d9635f', '#43a782', '#9c72c7', '#e37d47']
const imageFallback = 'https://images.unsplash.com/photo-1531415074968-036ba1b575da?auto=format&fit=crop&w=800&q=85'

function seedAuction(): Auction {
  const teams: Team[] = [
    { id: 't1', name: 'Mumbai Mariners', short: 'MM', color: '#e5b647', budget: 10000 },
    { id: 't2', name: 'Chennai Chargers', short: 'CC', color: '#6f8fe0', budget: 10000 },
    { id: 't3', name: 'Delhi Daredevils', short: 'DD', color: '#df6a62', budget: 10000 },
    { id: 't4', name: 'Bengaluru Blazers', short: 'BB', color: '#49a681', budget: 10000 },
  ]
  const names = [
    ['Arjun Mehta', 'India', 'Batter', 'Platinum', 1200],
    ['Dev Patel', 'India', 'All-rounder', 'Gold', 800],
    ['Rohan Singh', 'India', 'Fast bowler', 'Gold', 700],
    ['Kabir Nair', 'India', 'Wicketkeeper', 'Silver', 500],
    ['Liam Carter', 'Australia', 'Batter', 'Platinum', 1000],
    ['Noah Williams', 'England', 'All-rounder', 'Gold', 800],
    ['Ishan Reddy', 'India', 'Spinner', 'Silver', 400],
    ['Samir Khan', 'Pakistan', 'Fast bowler', 'Silver', 500],
    ['Aarav Joshi', 'India', 'Batter', 'Bronze', 300],
    ['Zane Morgan', 'South Africa', 'All-rounder', 'Gold', 700],
    ['Ritvik Das', 'India', 'Spinner', 'Bronze', 300],
    ['Ethan Wright', 'New Zealand', 'Fast bowler', 'Silver', 500],
  ]
  const players = names.map(([name, country, role, category, price], index) => ({
    id: `p${index + 1}`, name: String(name), country: String(country), role: String(role),
    category: String(category), basePrice: Number(price), maxPrice: Number(price) * 4,
    image: '', status: 'available' as PlayerStatus, currentBid: Number(price),
    bidTeamId: null, soldPrice: null, soldTeamId: null,
  }))
  return {
    name: 'CREEK PREMIER LEAGUE', season: 'SEASON 04 · 2025', purse: 10000, teams, players,
    currentPlayerId: players[0].id, increments: [100, 200, 300, 400],
  }
}

function readLocal(): Auction {
  try {
    const saved = localStorage.getItem(STORAGE_KEY)
    if (saved) return JSON.parse(saved) as Auction
  } catch (error) {
    console.error('Could not restore the saved auction; starting a fresh auction.', error)
  }
  return seedAuction()
}

function money(amount: number) {
  return new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 }).format(amount)
}

function stableStringify(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(',')}]`
  if (value && typeof value === 'object') {
    const entries = Object.entries(value as Record<string, unknown>).sort(([left], [right]) => left.localeCompare(right))
    return `{${entries.map(([key, item]) => `${JSON.stringify(key)}:${stableStringify(item)}`).join(',')}}`
  }
  return JSON.stringify(value) ?? 'undefined'
}

function App() {
  const [auction, setAuction] = useState<Auction>(readLocal)
  const [past, setPast] = useState<Auction[]>([])
  const [future, setFuture] = useState<Auction[]>([])
  const [tab, setTab] = useState<Tab>('Live auction')
  const [selectedIncrement, setSelectedIncrement] = useState(100)
  const [playerModal, setPlayerModal] = useState(false)
  const [teamModal, setTeamModal] = useState(false)
  const [settingsModal, setSettingsModal] = useState(false)
  const [cloudModal, setCloudModal] = useState(false)
  const [editingPlayer, setEditingPlayer] = useState<Player | null>(null)
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState('All players')
  const [notice, setNotice] = useState('')
  const [cloudId, setCloudId] = useState(() => new URLSearchParams(location.search).get('auction'))
  const [viewer, setViewer] = useState(() => new URLSearchParams(location.search).has('auction'))
  const [cloudUser, setCloudUser] = useState<string | null>(null)
  const [mobileNav, setMobileNav] = useState(false)
  const noticeTimer = useRef<number | undefined>(undefined)
  const auctionRef = useRef(auction)
  useEffect(() => { auctionRef.current = auction }, [auction])

  const announce = (message: string) => {
    setNotice(message)
    window.clearTimeout(noticeTimer.current)
    noticeTimer.current = window.setTimeout(() => setNotice(''), 2800)
  }

  const commit = (next: Auction) => {
    setPast((items) => [...items.slice(-39), auction])
    setFuture([])
    setAuction(next)
  }

  useEffect(() => {
    if (!viewer) localStorage.setItem(STORAGE_KEY, JSON.stringify(auction))
  }, [auction, viewer])

  useEffect(() => {
    let active = true
    getCloudSession().then((session) => { if (active) setCloudUser(session?.user.email ?? null) })
    if (!cloudId) return () => { active = false }
    Promise.all([getCloudAuction(cloudId), getCloudSession()]).then(([remote, session]) => {
      if (active && remote) {
        setAuction(remote.state as unknown as Auction)
        const isOwner = session?.user.id === remote.owner_id
        setViewer(!isOwner)
        if (isOwner) setCloudUser(session.user.email ?? null)
      }
      else if (active) announce('That live auction could not be found.')
    }).catch(() => { if (active) announce('Could not connect to this live auction.') })
    const unsubscribe = listenToAuction(cloudId, (remote) => {
      if (active && stableStringify(remote) !== stableStringify(auctionRef.current)) {
        setAuction(remote as unknown as Auction)
      }
    })
    return () => { active = false; unsubscribe() }
  }, [cloudId])

  useEffect(() => {
    if (cloudId && !viewer) {
      updateCloudAuction(cloudId, auction).catch(() => announce('Cloud sync failed. Check your connection.'))
    }
  }, [auction, cloudId, viewer])

  const currentPlayer = auction.players.find((player) => player.id === auction.currentPlayerId) ?? null
  const soldPlayers = auction.players.filter((player) => player.status === 'sold')
  const remainingPlayers = auction.players.filter((player) => player.status === 'available' || player.status === 'live')
  const spent = soldPlayers.reduce((sum, player) => sum + (player.soldPrice ?? 0), 0)
  const spendable = auction.teams.reduce((sum, team) => sum + team.budget, 0)
  const soldCount = soldPlayers.length
  const completion = auction.players.length ? Math.round((soldCount / auction.players.length) * 100) : 0

  const teamStats = auction.teams.map((team) => {
    const roster = soldPlayers.filter((player) => player.soldTeamId === team.id)
    return { ...team, roster, spent: roster.reduce((sum, player) => sum + (player.soldPrice ?? 0), 0) }
  })

  const changeBid = (increment: number) => {
    if (!currentPlayer || viewer) return
    const nextBid = currentPlayer.currentBid + increment
    if (nextBid > currentPlayer.maxPrice) return announce('Maximum bid reached for this player.')
    const team = auction.teams.find((item) => item.id === currentPlayer.bidTeamId)
    if (team && team.budget < increment) return announce(`${team.name} does not have enough purse remaining.`)
    const debitedTeams = auction.teams.map((item) => item.id === currentPlayer.bidTeamId
      ? { ...item, budget: item.budget + currentPlayer.currentBid - nextBid }
      : item)
    const updated = { ...currentPlayer, status: 'live' as const, currentBid: nextBid }
    commit({ ...auction, teams: debitedTeams, players: auction.players.map((item) => item.id === updated.id ? updated : item) })
  }

  const assignBid = (teamId: string) => {
    if (!currentPlayer || viewer) return
    const team = auction.teams.find((item) => item.id === teamId)
    if (!team) return
    const amount = currentPlayer.currentBid
    const previous = auction.teams.find((item) => item.id === currentPlayer.bidTeamId)
    if (previous?.id === team.id) return
    if (team.budget < amount) return announce('This team does not have enough purse remaining.')
    const teams = auction.teams.map((item) => {
      if (item.id === previous?.id) return { ...item, budget: item.budget + amount }
      if (item.id === team.id) return { ...item, budget: item.budget - amount }
      return item
    })
    commit({
      ...auction, teams,
      players: auction.players.map((item) => item.id === currentPlayer.id
        ? { ...item, status: 'live', bidTeamId: teamId } : item),
    })
  }

  const sellPlayer = () => {
    if (!currentPlayer || viewer) return
    if (!currentPlayer.bidTeamId) return announce('Choose a team before selling this player.')
    const updated = {
      ...currentPlayer, status: 'sold' as const, soldPrice: currentPlayer.currentBid,
      soldTeamId: currentPlayer.bidTeamId,
    }
    commit({ ...auction, players: auction.players.map((item) => item.id === updated.id ? updated : item) })
    announce(`${updated.name} sold to ${auction.teams.find((team) => team.id === updated.soldTeamId)?.name}.`)
  }

  const markUnsold = () => {
    if (!currentPlayer || viewer) return
    if (currentPlayer.bidTeamId) return announce('A player with a leading bid cannot be marked unsold.')
    commit({
      ...auction,
      players: auction.players.map((player) => player.id === currentPlayer.id
        ? { ...player, status: 'unsold' as const } : player),
    })
    announce(`${currentPlayer.name} marked unsold.`)
  }

  const nextPlayer = (random = false, playerId?: string) => {
    if (viewer) return
    if (currentPlayer?.bidTeamId) return announce('Sell the current player before moving to the next lot.')
    const pool = auction.players.filter((player) => player.status === 'available' || player.status === 'live')
      .filter((player) => player.id !== currentPlayer?.id)
    const playersWithCurrentClosed = auction.players.map((player) =>
      player.id === currentPlayer?.id && player.status !== 'sold'
        ? { ...player, status: 'unsold' as const }
        : player,
    )
    if (!pool.length) {
      commit({ ...auction, currentPlayerId: null, players: playersWithCurrentClosed })
      return announce('All players have been auctioned.')
    }
    const choice = playerId ? pool.find((player) => player.id === playerId) ?? pool[0]
      : random ? pool[Math.floor(Math.random() * pool.length)] : pool[0]
    commit({
      ...auction, currentPlayerId: choice.id,
      players: playersWithCurrentClosed.map((player) => player.id === choice.id
        ? { ...player, status: 'live', currentBid: player.basePrice, bidTeamId: null, soldPrice: null, soldTeamId: null }
        : player),
    })
    setTab('Live auction')
  }

  const undo = () => {
    if (!past.length) return
    setFuture((items) => [auction, ...items])
    setAuction(past[past.length - 1])
    setPast((items) => items.slice(0, -1))
  }
  const redo = () => {
    if (!future.length) return
    setPast((items) => [...items, auction])
    setAuction(future[0])
    setFuture((items) => items.slice(1))
  }

  const copyViewerLink = async () => {
    if (!cloudId) return setCloudModal(true)
    const url = `${location.origin}${location.pathname}?auction=${cloudId}`
    await navigator.clipboard.writeText(url)
    announce('Viewer link copied to clipboard.')
  }

  const updatePlayer = (player: Player) => {
    const updatedPlayer = player.status === 'sold'
      ? player
      : { ...player, currentBid: Math.max(player.currentBid, player.basePrice) }
    commit({
      ...auction,
      players: auction.players.map((item) => item.id === player.id ? updatedPlayer : item),
    })
  }

  const addPlayer = (player: Omit<Player, 'id' | 'status' | 'currentBid' | 'bidTeamId' | 'soldPrice' | 'soldTeamId'>) => {
    const created: Player = {
      ...player, id: crypto.randomUUID(), status: 'available', currentBid: player.basePrice,
      bidTeamId: null, soldPrice: null, soldTeamId: null,
    }
    commit({ ...auction, players: [...auction.players, created], currentPlayerId: auction.currentPlayerId ?? created.id })
    setPlayerModal(false)
  }

  const addTeam = (name: string) => {
    const trimmed = name.trim()
    if (!trimmed) return
    commit({
      ...auction,
      teams: [...auction.teams, {
        id: crypto.randomUUID(), name: trimmed, short: trimmed.split(/\s+/).map((part) => part[0]).join('').slice(0, 3).toUpperCase(),
        color: colors[auction.teams.length % colors.length], budget: auction.purse,
      }],
    })
    setTeamModal(false)
  }

  const saveCloud = async (email: string, password: string, action: 'signin' | 'signup') => {
    try {
      const session = action === 'signup'
        ? (await signUp(email, password)).session
        : await signIn(email, password)
      if (!session) {
        setCloudUser(null)
        announce('Check your email to confirm your account, then sign in.')
      } else {
        setCloudUser(session.user.email ?? email)
        const existing = cloudId ? await getCloudAuction(cloudId) : null
        if (cloudId) {
          if (existing?.owner_id !== session.user.id) throw new Error('This account does not own the linked auction.')
          setAuction(existing.state as unknown as Auction)
          setViewer(false)
          announce('Auction owner controls enabled.')
        } else {
          const remote = await createCloudAuction(auction)
          setCloudId(remote.id)
          setViewer(false)
          history.replaceState(null, '', `?auction=${remote.id}`)
          announce('Live auction is ready to share.')
        }
      }
      setCloudModal(false)
    } catch (error) {
      announce(error instanceof Error ? error.message : 'Could not connect to Supabase.')
    }
  }

  const filteredPlayers = auction.players.filter((player) => {
    const matchesQuery = `${player.name} ${player.role} ${player.country}`.toLowerCase().includes(query.toLowerCase())
    return matchesQuery && (filter === 'All players' || player.status === filter.toLowerCase())
  })

  return (
    <div className="app-shell">
      <aside className={`sidebar ${mobileNav ? 'sidebar-open' : ''}`}>
        <div className="brand">
          <div className="brand-mark"><Gavel size={19} strokeWidth={2.6} /></div>
          <div><strong>CREASE<span>AUCTION</span></strong><small>CRICKET • LIVE BIDDING</small></div>
          <button className="icon-btn mobile-close" onClick={() => setMobileNav(false)} aria-label="Close menu"><X size={18} /></button>
        </div>
        <div className="season-select"><div className="season-icon"><Trophy size={17} /></div><div><span>TOURNAMENT</span><strong>{auction.name}</strong></div><ChevronDown size={16} /></div>
        <div className="nav-label">WORKSPACE</div>
        <nav className="main-nav">
          {([
            ['Live auction', LayoutDashboard], ['Players', Users], ['Teams', ShieldCheck], ['Results', Trophy],
          ] as const).map(([label, Icon]) => (
            <button key={label} className={`nav-item ${tab === label ? 'active' : ''}`} onClick={() => { setTab(label); setMobileNav(false) }}>
              <Icon size={18} /><span>{label}</span>{label === 'Live auction' && <i className="live-dot" />}
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="side-live-card">
            <div className="live-eyebrow"><span className="live-pulse" /> LIVE STATUS</div>
            <div className="live-stat"><strong>{soldCount}<small>/{auction.players.length}</small></strong><span>players sold</span></div>
            <div className="progress-track"><span style={{ width: `${completion}%` }} /></div>
            <div className="progress-foot"><span>Auction progress</span><b>{completion}%</b></div>
          </div>
          <button className="nav-item support-link" onClick={() => setCloudModal(true)}><CircleHelp size={18} /><span>Share & connect</span></button>
          <div className="profile">
            <div className="avatar owner-avatar">{cloudUser ? cloudUser[0].toUpperCase() : 'O'}</div>
            <div className="profile-copy"><strong>{viewer ? 'Live viewer' : cloudUser ?? 'Auction owner'}</strong><span>{viewer ? 'VIEW ONLY' : cloudId ? 'CLOUD AUCTION' : 'LOCAL AUCTION'}</span></div>
            <MoreHorizontal size={19} className="muted" />
          </div>
        </div>
      </aside>

      <main className="main-content">
        <header className="topbar">
          <button className="icon-btn menu-btn" aria-label="Open menu" onClick={() => setMobileNav(true)}><Menu size={20} /></button>
          <div className="crumb"><span>Auctions</span><span className="crumb-slash">/</span><b>{tab}</b></div>
          <div className="topbar-actions">
            <span className={`connection ${cloudId ? 'connected' : ''}`}><i />{cloudId ? 'LIVE SYNC' : 'LOCAL MODE'}</span>
            <button className="icon-btn" title="Undo" onClick={undo} disabled={!past.length || viewer}><Undo2 size={18} /></button>
            <button className="icon-btn" title="Redo" onClick={redo} disabled={!future.length || viewer}><Redo2 size={18} /></button>
            <button className="btn btn-ghost share-btn" onClick={copyViewerLink}><Link2 size={16} /> Share live</button>
            <button className="btn btn-primary" onClick={() => { setEditingPlayer(null); setPlayerModal(true) }} disabled={viewer}><Plus size={16} /> Add player</button>
          </div>
        </header>

        <div className="page-wrap">
          <div className="page-heading">
            <div><div className="eyebrow"><span className="eyebrow-line" /> {auction.season}</div><h1>{tab === 'Live auction' ? 'Auction floor' : tab}</h1>
              <p>{tab === 'Live auction' ? 'The next big signing starts here.' : tab === 'Players' ? 'Manage your player pool and base prices.' : tab === 'Teams' ? 'Track every franchise purse and squad.' : 'The final breakdown, ready to share.'}</p>
            </div>
            <div className="heading-tools">
              <button className="btn btn-ghost" onClick={copyViewerLink}><Eye size={16} /> Viewer link</button>
              <button className="btn btn-ghost" onClick={() => setTab('Results')}><ArrowDownToLine size={16} /> Export report</button>
              <button className="btn btn-ghost" onClick={() => setSettingsModal(true)} disabled={viewer}><Settings2 size={16} /> Auction settings</button>
            </div>
          </div>

          <section className="stats-row">
            <StatCard label="Total purse" value={`₹${money(auction.purse * auction.teams.length)}`} detail={`${auction.teams.length} franchises`} icon={<Wallet size={18} />} tone="gold" />
            <StatCard label="Purse remaining" value={`₹${money(spendable)}`} detail={`${spendable ? Math.round(spendable / Math.max(auction.purse * auction.teams.length, 1) * 100) : 0}% available`} icon={<BadgeIndianRupee size={18} />} tone="green" />
            <StatCard label="Players sold" value={`${soldCount}`} detail={`${remainingPlayers.length} still in the pool`} icon={<Users size={18} />} tone="blue" />
            <StatCard label="Total spend" value={`₹${money(spent)}`} detail="Across all franchises" icon={<Activity size={18} />} tone="violet" />
          </section>

          {tab === 'Live auction' && (
            <>
              <div className="section-title"><div><h2>Live auction</h2><p>Round 01 <span>•</span> Main draft</p></div><div className="live-badge"><span className="live-pulse" /> ON THE FLOOR</div></div>
              <section className="auction-grid">
                <div className="auction-stage">
                  <div className="stage-topline"><span><span className="live-pulse" /> LIVE NOW</span><span className="lot-number">LOT {String(Math.max(1, soldCount + 1)).padStart(2, '0')} <i> / {String(auction.players.length).padStart(2, '0')}</i></span></div>
                  {currentPlayer ? (
                    <>
                      <div className="player-showcase">
                        <div className="player-photo">
                          <img src={currentPlayer.image || imageFallback} alt="" onError={(event) => { event.currentTarget.src = imageFallback }} />
                          <div className="photo-shade" />
                          <span className="category-tag"><Sparkles size={12} /> {currentPlayer.category}</span>
                          <span className="country-tag">{currentPlayer.country}</span>
                          <div className="photo-player-name"><span>{currentPlayer.role.toUpperCase()}</span><strong>{currentPlayer.name}</strong><small>AVAILABLE FOR SIGNING</small></div>
                        </div>
                        <div className="bid-panel">
                          <div className="bid-label">CURRENT BID</div>
                          <div className="bid-amount"><span>₹</span>{money(currentPlayer.currentBid)}</div>
                          <div className="base-price">BASE PRICE <b>₹{money(currentPlayer.basePrice)}</b><span>MAX ₹{money(currentPlayer.maxPrice)}</span></div>
                          <div className="bid-divider" />
                          <div className="bid-controls">
                            <label>RAISE BY</label>
                            <div className="increment-options">{auction.increments.map((step) => <button key={step} onClick={() => setSelectedIncrement(step)} className={selectedIncrement === step ? 'selected' : ''}>+{step}</button>)}</div>
                          </div>
                          <button className="btn btn-bid" onClick={() => changeBid(selectedIncrement)} disabled={viewer}><Gavel size={17} /> Place bid <span>+₹{money(selectedIncrement)}</span></button>
                          {currentPlayer.bidTeamId && <div className="leading-team"><Crown size={14} /> Leading bid <b>{auction.teams.find((team) => team.id === currentPlayer.bidTeamId)?.name}</b></div>}
                        </div>
                      </div>
                      <div className="stage-footer">
                        <div className="current-player-info"><span className="player-counter">PLAYER {Math.min(soldCount + 1, auction.players.length)} OF {auction.players.length}</span><div className="player-progress"><span style={{ width: `${completion}%` }} /></div></div>
                        <div className="stage-actions"><button className="btn btn-ghost btn-small" onClick={markUnsold} disabled={viewer || Boolean(currentPlayer.bidTeamId)}>Unsold</button><button className="btn btn-ghost btn-small" onClick={() => nextPlayer(true)} disabled={viewer}><Shuffle size={14} /> Random next</button><button className="btn btn-sell" onClick={sellPlayer} disabled={viewer || !currentPlayer.bidTeamId}><Check size={16} /> Sell player</button></div>
                      </div>
                    </>
                  ) : <div className="empty-auction"><Trophy size={30} /><h3>That's a wrap!</h3><p>Every player in the pool has been auctioned.</p><button className="btn btn-primary" onClick={() => setTab('Results')}>View final results</button></div>}
                </div>

                <aside className="teams-panel">
                  <div className="panel-heading"><div><h3>Franchises</h3><p>Live purse & squad status</p></div><button className="icon-btn" aria-label="Add team" onClick={() => setTeamModal(true)} disabled={viewer}><Plus size={17} /></button></div>
                  <div className="team-list">{teamStats.map((team) => {
                    const isLeading = currentPlayer?.bidTeamId === team.id
                    return <button key={team.id} className={`team-row ${isLeading ? 'team-leading' : ''}`} onClick={() => assignBid(team.id)} disabled={viewer || !currentPlayer}>
                      <div className="team-badge" style={{ '--team-color': team.color } as React.CSSProperties}>{team.short}</div>
                      <div className="team-meta"><strong>{team.name}{isLeading && <Crown size={12} />}</strong><span>{team.roster.length} players <i>·</i> {isLeading ? 'leading bid' : 'tap to bid'}</span></div>
                      <div className="team-purse"><strong>₹{money(team.budget)}</strong><span>REMAINING</span></div>
                    </button>
                  })}</div>
                  <button className="btn btn-team-add" onClick={() => setTeamModal(true)} disabled={viewer}><Plus size={15} /> Add franchise</button>
                  <div className="panel-total"><span><Wallet size={14} /> Combined purse remaining</span><b>₹{money(spendable)}</b></div>
                </aside>
              </section>
              <section className="below-grid">
                <div className="card recent-card"><div className="panel-heading"><div><h3>Latest signings</h3><p>Players sold in this auction</p></div><button className="text-button" onClick={() => setTab('Results')}>View all <span>→</span></button></div>
                  {soldPlayers.length ? <div className="signing-list">{soldPlayers.slice(-4).reverse().map((player) => <SigningRow key={player.id} player={player} team={auction.teams.find((team) => team.id === player.soldTeamId)} />)}</div> : <div className="mini-empty"><History size={17} /> Sold players will appear here</div>}
                </div>
                <div className="card pool-card"><div className="panel-heading"><div><h3>Up next</h3><p>Available in the player pool</p></div><span className="pool-count">{remainingPlayers.length} left</span></div>
                  {remainingPlayers.filter((player) => player.id !== currentPlayer?.id).slice(0, 3).map((player, index) => <button className="up-next-row" key={player.id} onClick={() => !viewer && nextPlayer(false, player.id)}><span className="up-next-index">{String(index + 1).padStart(2, '0')}</span><span className="up-next-name"><b>{player.name}</b><small>{player.role} · {player.country}</small></span><span className="up-next-base">₹{money(player.basePrice)}</span><ChevronDown size={14} className="next-arrow" /></button>)}
                </div>
              </section>
            </>
          )}

          {tab === 'Players' && <section className="card table-card"><div className="table-toolbar"><div><h3>Player pool</h3><p>{auction.players.length} registered players</p></div><div className="table-controls"><div className="search-box"><Search size={16} /><input placeholder="Search players..." value={query} onChange={(event) => setQuery(event.target.value)} /></div><select value={filter} onChange={(event) => setFilter(event.target.value)}><option>All players</option><option>Available</option><option>Sold</option><option>Unsold</option><option>Live</option></select><button className="btn btn-primary" onClick={() => { setEditingPlayer(null); setPlayerModal(true) }} disabled={viewer}><Plus size={15} /> Add player</button></div></div>
            <div className="table-scroll"><table><thead><tr><th>PLAYER</th><th>ROLE</th><th>COUNTRY</th><th>BASE PRICE</th><th>MAX BID</th><th>STATUS</th><th /></tr></thead><tbody>{filteredPlayers.map((player) => <tr key={player.id}>
              <td><div className="table-player">{player.image ? <img src={player.image} alt="" /> : <div className="small-avatar">{player.name.split(' ').map((part) => part[0]).join('')}</div>}<div><b>{player.name}</b><span>{player.category}</span></div></div></td><td>{player.role}</td><td>{player.country}</td><td>₹{money(player.basePrice)}</td><td>₹{money(player.maxPrice)}</td><td><span className={`status-pill status-${player.status}`}>{player.status}</span></td><td><button className="icon-btn" aria-label={`Edit ${player.name}`} onClick={() => { setEditingPlayer(player); setPlayerModal(true) }} disabled={viewer}><Pencil size={15} /></button></td>
            </tr>)}</tbody></table></div>
          </section>}

          {tab === 'Teams' && <section className="team-cards">{teamStats.map((team) => <div className="card franchise-card" key={team.id}><div className="franchise-card-top"><div className="team-badge large-badge" style={{ '--team-color': team.color } as React.CSSProperties}>{team.short}</div><div><h3>{team.name}</h3><span>{team.roster.length} players signed</span></div><MoreHorizontal size={18} className="muted" /></div><div className="franchise-money"><div><span>PURSE LEFT</span><b>₹{money(team.budget)}</b></div><div><span>TOTAL SPENT</span><b>₹{money(team.spent)}</b></div></div><div className="purse-track"><span style={{ width: `${Math.min(100, team.budget / auction.purse * 100)}%`, background: team.color }} /></div><div className="roster-head"><span>SQUAD</span><span>{team.roster.length} players</span></div>{team.roster.length ? team.roster.map((player) => <div className="roster-row" key={player.id}><span>{player.name}<small>{player.role}</small></span><b>₹{money(player.soldPrice ?? 0)}</b></div>) : <div className="no-roster">No players signed yet</div>}</div>)}<button className="add-team-card" onClick={() => setTeamModal(true)} disabled={viewer}><Plus size={20} /><b>Add a franchise</b><span>Set up another auction team</span></button></section>}

          {tab === 'Results' && <section className="card results-card"><div className="results-header"><div><div className="eyebrow"><span className="eyebrow-line" /> AUCTION SUMMARY</div><h2>Squad & purse report</h2><p>{auction.name} · {auction.season}</p></div><button className="btn btn-primary" onClick={() => window.print()}><ArrowDownToLine size={16} /> Download PDF</button></div><div className="report-total"><div><span>TOTAL PLAYERS SOLD</span><b>{soldCount}<small> / {auction.players.length}</small></b></div><div><span>TOTAL AUCTION SPEND</span><b>₹{money(spent)}</b></div><div><span>UNSPENT PURSE</span><b>₹{money(spendable)}</b></div></div><div className="table-scroll"><table><thead><tr><th>FRANCHISE</th><th>PLAYERS BOUGHT</th><th>AMOUNT SPENT</th><th>PURSE LEFT</th><th>SQUAD</th></tr></thead><tbody>{teamStats.map((team) => <tr key={team.id}><td><div className="report-team"><span className="tiny-team" style={{ '--team-color': team.color } as React.CSSProperties}>{team.short}</span><b>{team.name}</b></div></td><td>{team.roster.length}</td><td>₹{money(team.spent)}</td><td><b className="remaining-amount">₹{money(team.budget)}</b></td><td>{team.roster.length ? team.roster.map((player) => player.name).join(', ') : '—'}</td></tr>)}</tbody></table></div><div className="results-foot"><span><Clock3 size={15} /> Live report · current session</span><button className="btn btn-ghost" onClick={() => window.print()}><ArrowDownToLine size={15} /> Print / Save as PDF</button></div></section>}

          <footer className="page-footer"><span>CREASE AUCTION <i>•</i> BUILT FOR THE BIG MOMENTS</span><span><span className="live-pulse" /> {cloudId ? 'Live updates enabled' : 'Local preview'} <i>·</i> {viewer ? 'Spectator mode' : 'Owner controls enabled'}</span></footer>
        </div>
      </main>

      {playerModal && <PlayerModal player={editingPlayer} onClose={() => setPlayerModal(false)} onSave={(player) => {
        if (editingPlayer) updatePlayer({ ...editingPlayer, ...player })
        else addPlayer(player)
        setPlayerModal(false)
      }} />}
      {teamModal && <TeamModal onClose={() => setTeamModal(false)} onSave={addTeam} />}
      {settingsModal && <SettingsModal auction={auction} minimumPurse={Math.max(0, ...teamStats.map((team) => team.spent))} onClose={() => setSettingsModal(false)} onSave={(name, season, purse) => {
        if (purse < Math.max(0, ...teamStats.map((team) => team.spent))) {
          announce('Purse cannot be lower than the amount already spent by a franchise.')
          return false
        }
        const difference = purse - auction.purse
        commit({
          ...auction, name: name.trim(), season: season.trim(), purse,
          teams: auction.teams.map((team) => ({ ...team, budget: Math.max(0, team.budget + difference) })),
        })
        setSettingsModal(false)
        return true
      }} />}
      {cloudModal && <CloudModal configured={cloudConfigured} cloudId={cloudId} cloudUser={cloudUser} onClose={() => setCloudModal(false)} onAuth={saveCloud} onSignOut={async () => { await signOut(); setCloudUser(null); setCloudId(null); setViewer(false); history.replaceState(null, '', location.pathname); setCloudModal(false) }} onCopy={copyViewerLink} />}
      {notice && <div className="toast"><Check size={17} />{notice}<button onClick={() => setNotice('')}><X size={15} /></button></div>}
    </div>
  )
}

function StatCard({ label, value, detail, icon, tone }: { label: string; value: string; detail: string; icon: React.ReactNode; tone: string }) {
  return <div className="stat-card"><div className={`stat-icon ${tone}`}>{icon}</div><div className="stat-copy"><span>{label}</span><b>{value}</b><small>{detail}</small></div><MoreHorizontal size={17} className="stat-more" /></div>
}

function SigningRow({ player, team }: { player: Player; team?: Team }) {
  return <div className="signing-row"><div className="signed-avatar" style={{ '--team-color': team?.color ?? '#889' } as React.CSSProperties}>{team?.short ?? '—'}</div><div className="signing-copy"><b>{player.name}</b><span>{team?.name ?? 'Unknown franchise'}</span></div><div className="signing-price"><b>₹{money(player.soldPrice ?? 0)}</b><span>SOLD</span></div></div>
}

function PlayerModal({ player, onClose, onSave }: {
  player: Player | null; onClose: () => void
  onSave: (player: Omit<Player, 'id' | 'status' | 'currentBid' | 'bidTeamId' | 'soldPrice' | 'soldTeamId'>) => void
}) {
  const [name, setName] = useState(player?.name ?? '')
  const [role, setRole] = useState(player?.role ?? 'Batter')
  const [country, setCountry] = useState(player?.country ?? 'India')
  const [category, setCategory] = useState(player?.category ?? 'Gold')
  const [basePrice, setBasePrice] = useState(player?.basePrice ?? 500)
  const [maxPrice, setMaxPrice] = useState(player?.maxPrice ?? 5000)
  const [image, setImage] = useState(player?.image ?? '')
  const [error, setError] = useState('')
  const fileRef = useRef<HTMLInputElement>(null)
  const selectImage = async (file?: File) => {
    if (!file) return
    if (!file.type.startsWith('image/')) return setError('Choose an image file.')
    if (file.size > 2 * 1024 * 1024) return setError('Images must be smaller than 2 MB.')
    try {
      const bitmap = await createImageBitmap(file)
      const ratio = Math.min(1, 600 / bitmap.width, 760 / bitmap.height)
      const canvas = document.createElement('canvas')
      canvas.width = Math.round(bitmap.width * ratio)
      canvas.height = Math.round(bitmap.height * ratio)
      const context = canvas.getContext('2d')
      if (!context) throw new Error('Image processing is unavailable.')
      context.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
      bitmap.close()
      canvas.toBlob((blob) => {
        if (!blob) return setError('Could not process this image.')
        const reader = new FileReader()
        reader.onload = () => { setError(''); setImage(String(reader.result)) }
        reader.onerror = () => setError('Could not read this image.')
        reader.readAsDataURL(blob)
      }, 'image/jpeg', 0.78)
    } catch {
      setError('Could not process this image.')
    }
  }
  const submit = (event: React.FormEvent) => {
    event.preventDefault()
    if (!name.trim()) return setError('Enter the player name.')
    if (basePrice < 0 || maxPrice < Math.max(basePrice, player?.currentBid ?? basePrice)) return setError('Maximum bid must be at least the base price and current bid.')
    onSave({ name: name.trim(), role, country: country.trim() || 'India', category, basePrice: Number(basePrice), maxPrice: Number(maxPrice), image })
  }
  return <Modal title={player ? 'Edit player' : 'Add player to pool'} subtitle="Set up player details and bidding limits." onClose={onClose}>
    <form className="form-grid" onSubmit={submit}>
      <div className="photo-upload" onClick={() => fileRef.current?.click()} role="button" tabIndex={0} onKeyDown={(event) => event.key === 'Enter' && fileRef.current?.click()}>
        {image ? <img src={image} alt="" /> : <div className="upload-placeholder"><Plus size={19} /><span>Upload player photo</span><small>JPG, PNG · up to 2 MB</small></div>}
        <input ref={fileRef} type="file" accept="image/*" hidden onChange={(event) => selectImage(event.target.files?.[0])} />
        {image && <button type="button" className="remove-photo" onClick={(event) => { event.stopPropagation(); setImage('') }} aria-label="Remove photo"><X size={14} /></button>}
      </div>
      <label className="form-label">PLAYER NAME<input autoFocus value={name} onChange={(event) => setName(event.target.value)} placeholder="e.g. Arjun Mehta" /></label>
      <div className="form-row"><label className="form-label">PLAYING ROLE<select value={role} onChange={(event) => setRole(event.target.value)}>{['Batter', 'Bowler', 'All-rounder', 'Wicketkeeper', 'Fast bowler', 'Spinner'].map((item) => <option key={item}>{item}</option>)}</select></label><label className="form-label">CATEGORY<select value={category} onChange={(event) => setCategory(event.target.value)}>{['Platinum', 'Gold', 'Silver', 'Bronze', 'Uncapped'].map((item) => <option key={item}>{item}</option>)}</select></label></div>
      <label className="form-label">COUNTRY<input value={country} onChange={(event) => setCountry(event.target.value)} placeholder="India" /></label>
      <div className="form-row"><label className="form-label">BASE PRICE (₹)<input type="number" min="0" step="100" value={basePrice} onChange={(event) => setBasePrice(Number(event.target.value))} /></label><label className="form-label">MAX BID (₹)<input type="number" min={basePrice} step="100" value={maxPrice} onChange={(event) => setMaxPrice(Number(event.target.value))} /></label></div>
      {error && <p className="form-error">{error}</p>}
      <div className="modal-actions"><button type="button" className="btn btn-ghost" onClick={onClose}>Cancel</button><button className="btn btn-primary" type="submit"><Check size={15} /> {player ? 'Save changes' : 'Add player'}</button></div>
    </form>
  </Modal>
}

function TeamModal({ onClose, onSave }: { onClose: () => void; onSave: (name: string) => void }) {
  const [name, setName] = useState('')
  return <Modal title="Add a franchise" subtitle="Create a team with the tournament purse." onClose={onClose}><form onSubmit={(event) => { event.preventDefault(); onSave(name) }}><label className="form-label">FRANCHISE NAME<input autoFocus value={name} onChange={(event) => setName(event.target.value)} placeholder="e.g. Jaipur Jaguars" /></label><div className="modal-actions"><button type="button" className="btn btn-ghost" onClick={onClose}>Cancel</button><button className="btn btn-primary" type="submit"><Plus size={15} /> Add franchise</button></div></form></Modal>
}

function SettingsModal({ auction, minimumPurse, onClose, onSave }: {
  auction: Auction; minimumPurse: number; onClose: () => void
  onSave: (name: string, season: string, purse: number) => boolean
}) {
  const [name, setName] = useState(auction.name)
  const [season, setSeason] = useState(auction.season)
  const [purse, setPurse] = useState(auction.purse)
  return <Modal title="Auction settings" subtitle="Update the event details and franchise purse." onClose={onClose}>
    <form onSubmit={(event) => { event.preventDefault(); if (name.trim() && season.trim() && purse >= minimumPurse) onSave(name, season, purse) }}>
      <label className="form-label">TOURNAMENT NAME<input required value={name} onChange={(event) => setName(event.target.value)} /></label>
      <label className="form-label" style={{ marginTop: 12 }}>SEASON / ROUND<input required value={season} onChange={(event) => setSeason(event.target.value)} /></label>
      <label className="form-label" style={{ marginTop: 12 }}>PURSE PER FRANCHISE (₹)<input type="number" min={minimumPurse} step="100" required value={purse} onChange={(event) => setPurse(Number(event.target.value))} /><small className="field-note">Must cover each franchise’s current spend. Changing the purse adjusts each team's remaining balance.</small></label>
      <div className="modal-actions"><button type="button" className="btn btn-ghost" onClick={onClose}>Cancel</button><button className="btn btn-primary" type="submit"><Check size={15} /> Save settings</button></div>
    </form>
  </Modal>
}

function CloudModal({ configured, cloudId, cloudUser, onClose, onAuth, onSignOut, onCopy }: {
  configured: boolean; cloudId: string | null; cloudUser: string | null; onClose: () => void
  onAuth: (email: string, password: string, action: 'signin' | 'signup') => Promise<void>
  onSignOut: () => void; onCopy: () => void
}) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [action, setAction] = useState<'signin' | 'signup'>('signup')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const submit = async (event: React.FormEvent) => {
    event.preventDefault(); setBusy(true); setError('')
    try { await onAuth(email, password, action) } catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not connect.') } finally { setBusy(false) }
  }
  return <Modal title={cloudId ? 'Share your live auction' : 'Go live with Supabase'} subtitle={cloudId ? 'Spectators can follow every bid from any browser.' : 'Set up secure, real-time sharing for your auction.'} onClose={onClose}>
    {cloudId && <div className="share-link-box"><div className="share-icon"><Link2 size={17} /></div><div><b>Public spectator link</b><span>Anyone with this link can watch live.</span></div><button className="btn btn-primary btn-small" onClick={onCopy}><Copy size={14} /> Copy link</button></div>}
    {!configured ? <div className="setup-notice"><Settings2 size={19} /><div><b>One-time setup required</b><p>Add your Supabase project URL and anon key to <code>.env.local</code>, then run the SQL in <code>supabase/schema.sql</code>. Setup steps are in the README.</p></div></div> : cloudUser ? <div className="setup-notice"><ShieldCheck size={19} /><div><b>Signed in as {cloudUser}</b><p>{cloudId ? 'Your auction is synced live.' : 'Create a cloud auction to share this session.'}</p><button className="btn btn-ghost btn-small" onClick={onSignOut}><LogOut size={14} /> Sign out</button></div></div> : <form onSubmit={submit} className="cloud-auth-form"><p className="cloud-form-hint">Create an owner account, or sign in to publish this auction. Spectators do not need an account.</p><label className="form-label">OWNER EMAIL<input type="email" required value={email} onChange={(event) => setEmail(event.target.value)} placeholder="you@example.com" /></label><label className="form-label">PASSWORD<input type="password" minLength={8} required value={password} onChange={(event) => setPassword(event.target.value)} placeholder="At least 8 characters" /></label>{error && <p className="form-error">{error}</p>}<button className="btn btn-primary auth-submit" disabled={busy}>{busy ? 'Connecting…' : action === 'signup' ? 'Create account & go live' : 'Sign in & go live'}</button><button type="button" className="text-button auth-switch" onClick={() => setAction(action === 'signup' ? 'signin' : 'signup')}>{action === 'signup' ? 'Already have an account? Sign in' : 'New to Crease? Create an account'}</button></form>}
  </Modal>
}

function Modal({ title, subtitle, onClose, children }: { title: string; subtitle: string; onClose: () => void; children: React.ReactNode }) {
  useEffect(() => {
    const closeOnEscape = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose() }
    window.addEventListener('keydown', closeOnEscape)
    return () => window.removeEventListener('keydown', closeOnEscape)
  }, [onClose])
  return <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}><section className="modal" role="dialog" aria-modal="true" aria-label={title}><div className="modal-header"><div><h2>{title}</h2><p>{subtitle}</p></div><button className="icon-btn" onClick={onClose} aria-label="Close"><X size={18} /></button></div>{children}</section></div>
}

export default App
