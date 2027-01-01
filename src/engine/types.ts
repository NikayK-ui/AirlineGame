export type ClassKey = 'Y' | 'W' | 'J' | 'F'
export const CLASSES: ClassKey[] = ['Y', 'W', 'J', 'F']
export type Cabin = Record<ClassKey, number>

export interface AircraftType {
  id: string
  name: string
  maker: string
  group: string
  from: number
  until: number | null
  seats: number
  range: number
  speed: number
  fuel: number
  runway: number
  price: number // mln USD, price level of `from` year
  maint: number // USD per flight hour, price level of `from` year
  note: string
  oew?: number // kg
  mtow?: number // kg
  hold?: number // m3 lower deck
  freighter?: boolean
  payload?: number // kg, freighters
  volume?: number // m3, freighters
  convert?: { payload: number; volume: number; cost: number; days: number; from: number } // passenger-to-freighter conversion
}

export type AirportSize = 'L' | 'M'

export interface Airport {
  iata: string
  name: string
  city: string
  country: string
  continent: string
  lat: number
  lon: number
  size: AirportSize
  /** Longest runway in metres (OurAirports), if known. */
  runway?: number
}

export interface Assignment {
  routeId: string
  weekly: number // round trips per week
}

export type Ife = 'none' | 'audio' | 'overhead' | 'seatback' | 'seatbackHd' | 'streaming'
export type Catering = 'none' | 'water' | 'drinks' | 'snack' | 'sandwich' | 'hotMeal' | 'multiCourse' | 'chef'

/** What one cabin class gets on board. "Free" means included in the ticket, otherwise passengers buy it. */
/** Things the crew sells from the trolley, on top of what is served for free. */
export type SaleItem = 'coffee' | 'softDrinks' | 'alcohol' | 'snacks' | 'meal'
export type PriceLevel = 'low' | 'normal' | 'high'
/** Duty-free (tax-free) assortment. */
export type ShopItem = 'perfume' | 'liquor' | 'tobacco' | 'watches' | 'souvenirs'

export interface ClassProduct {
  catering: Catering
  cateringFree: boolean
  /** Buy-on-board menu: items for sale with their price level. Missing = not sold. */
  menu?: Partial<Record<SaleItem, PriceLevel>>
  ifeFree: boolean
  wifiFree: boolean
  newspapers: boolean
  amenityKit: boolean
}

/** Cabin layout plus on-board product. Used by planes and by templates. */
export interface Config {
  cabin: Cabin
  ife: Ife // installed system, the same for the whole plane
  wifi: boolean
  dutyFree: boolean // buy-on-board shop (watches, perfume, ...)
  /** Shop assortment; missing = everything that may be sold that year. */
  shop?: Partial<Record<ShopItem, boolean>>
  product: Record<ClassKey, ClassProduct>
  templateName?: string
}

export interface Template extends Config {
  id: string
  name: string
  typeId: string
  turnaround?: number // minutes; applied with the template when the schedule allows it
}

export type PlaneStatus = 'active' | 'delivery' | 'reserve' | 'check' | 'broken' | 'convert' | 'retrofit'

export interface Plane {
  id: string
  typeId: string
  reg: string
  builtDay: number // game day the airframe was built (can be negative for used planes)
  owned: boolean
  leaseMonthly: number // USD, fixed at signing
  value: number // USD book value
  config: Config
  condition: number // 0..100
  turnaround: number // minutes
  status: PlaneStatus
  statusUntil: number // game day the status ends (delivery, check, broken)
  base: string // IATA of base airport
  schedule: Assignment[]
  freighter?: boolean // converted to a freighter
  /** Fuel-saving retrofits done or under way (winglets, engine kit, lighter seats). */
  retrofits?: ('winglets' | 'engine' | 'seats')[]
  /** Leased planes: the game day the lease ends and the plane goes back to the lessor. */
  leaseEnd?: number
  /** Leased planes: the first months were paid up front; no lease bill before this game day. */
  leasePaidUntil?: number
  /** Special livery from the library (id of a LiveryDesign), instead of the airline's own. */
  special?: string
  /** Fleet renewal: the old plane this new one will replace on delivery, and the other way round. */
  replaces?: string
  replacedBy?: string
  /** A reserve that went to the hangar or to heavy maintenance becomes a reserve again afterwards. */
  backToReserve?: boolean
  /** Flies for the subsidiary. */
  sub?: boolean
}

export interface Route {
  id: string
  from: string
  to: string
  distance: number // km
  prices: Cabin // USD one way
  cargoPrice?: number // USD per kg
  openedDay: number
  stats: RouteStats
  manualPrice?: boolean // the price agent leaves this route alone
  sub?: boolean // flown by the subsidiary
  hist?: RouteMonth[] // last 24 months
}

/** One month of a route: totals of its daily numbers. */
export interface RouteMonth {
  m: number // month since the start of the game
  days: number
  pax: number
  seats: number
  revenue: number
  cost: number
}

/** One month of the airline: totals of the days, and the state at its last day. */
export interface MonthStat {
  m: number
  days: number
  income: number
  costs: number
  tickets: number
  fuel: number
  pax: number
  seats: number
  cash: number
  planes: number
  routes: number
  rep: number
}

export interface RouteStats {
  pax: number // last day, both directions
  seats: number
  revenue: number
  cost: number
  onTime: number // 0..1
  cancelled: number
  service?: number // on-board product score
  transfer?: number // connecting passengers per day, both directions
  missed?: number // passengers who missed a connection
  /** What happened to the passengers who missed their connection onto this flight (per day), and what it cost. */
  missedHow?: { sameDay: number; hotel: number; other: number; eu: number; vouchers: number; hotels: number; rebooking: number; euComp: number }
  cargo?: number // kg per day, both directions
  cargoCap?: number // kg capacity per day, both directions
  cargoRevenue?: number
  /** The whole market on this route today (travellers per day, both directions) and who carried them. */
  market?: { total: number; you: number; rivals: { id: string; pax: number }[] }
  snow?: { at: string; level: number; cancelled: number } // snow at the snowiest end today: trouble 0..1, flights cancelled
  cargoSpecial?: number // kg per day of special cargo (outsize, animals, pharma), both directions
  legroom?: number // unused cabin space (0 = packed to the maximum), seat-weighted
  clean?: number // cleaning level the planes get on this route (0..3)
  ratio?: Partial<Cabin> // local passengers who wanted a seat per seat offered, per class (above 1: planes are too full)
  bestFare?: Partial<Cabin> // fare per class that would have earned the most today (only with a price agent)
  adGain?: number // extra profit per day a 15% demand campaign would have brought today (only with a marketing manager)
  /** Per class, both directions per day: passengers you carried (transfers included), seats you offered and the
   *  whole market of local travellers on the route. */
  classes?: Partial<Record<ClassKey, { pax: number; seats: number; market: number }>>
}

export type CleanLevel = 0 | 1 | 2 | 3 // none, basic, standard, premium

/** Contract with a cleaning company at a base. */
export interface CleaningContract {
  level: CleanLevel
  years: number
  start: number // game day
  until: number // game day the contract ends
  trouble?: { kind: 'sloppy' | 'strike'; until: number }
  /** Follow-up contract signed in the last 90 days; starts when this one ends. */
  next?: { level: CleanLevel; years: number }
}

export interface Base {
  iata: string
  openedDay: number
  runwayBonus: number // meters added by upgrades
  extraRunways: number
  terminal: boolean
  hub: boolean
  lounge?: number // 0..3
  /** Minimum connection time at a hub, minutes (default 60). */
  connectTime?: 45 | 60 | 90
  upgrade: null | Upgrade
  /** Second construction site: runway works and buildings can run at the same time (see worksOf in sim.ts). */
  upgrade2?: null | Upgrade
  /** Own maintenance base (MRO) and own catering kitchen: big late-game investments. */
  mro?: boolean
  kitchen?: boolean
  /** Own winter service: de-icing and snow clearing. */
  winter?: boolean
  /** Earned from other airlines by the winter service, in total. */
  winterEarned?: number
  cleaning?: CleaningContract
}

export interface Upgrade {
  kind: UpgradeKind
  readyDay: number
}

export type UpgradeKind = 'runway' | 'extraRunway' | 'terminal' | 'hub' | 'lounge' | 'winter'

export interface UsedOffer {
  id: string
  typeId: string
  builtDay: number
  price: number
  condition: number
}

export interface ActiveEvent {
  id: string
  kind: EventKind
  startDay: number
  endDay: number
  region?: { lat: number; lon: number; radius: number; name: string }
  factor: number
  weather?: WeatherKind // for storms: what kind of weather
  drift?: { lat: number; lon: number } // degrees per day for tropical storms that travel
  landDays?: number // days a tropical storm has been over land (it weakens and dies out)
  organizer?: string // an event an airline organised (a 'boom' around one city): the airline's name
}

export type WeatherKind = 'storm' | 'hurricane' | 'typhoon' | 'cyclone' | 'sandstorm' | 'snow' | 'fog' | 'wind' | 'thunder' | 'monsoon' | 'ice' | 'heat' | 'smoke' | 'volcano'

export type EventKind = 'fuelCrisis' | 'recession' | 'storm' | 'boom' | 'strike' | 'closure'

export interface NewsItem {
  day: number
  scope: 'world' | 'own'
  key: string
  params?: Record<string, string | number>
  /** Multiplayer: a player's own world news that still has to go to the other players. */
  bcast?: boolean
}

export interface LedgerDay {
  day: number
  revenue: number
  fuel: number
  maintenance: number
  crew: number
  fees: number
  gates: number
  service: number
  onboardSales: number
  compensation?: number
  /** Missed connections: meal vouchers, hotels, tickets on other airlines and EU compensation. */
  connections?: number
  agents?: number
  marketing?: number
  loyalty?: number
  lounges?: number
  pointsSales?: number
  cargoRevenue?: number
  cargoCosts?: number
  alliance?: number
  allianceIncome?: number
  tax?: number
  /** Running costs of facilities (maintenance base, training centre, kitchens) and what they earn from other airlines. */
  facilities?: number
  facilityIncome?: number
  cleaning?: number
  /** Ticket sales: travel agent commission and booking systems. */
  sales?: number
  leases: number
  overhead: number
  interest: number
  pax: number
}

export type FinanceState = 'ok' | 'warning' | 'administration' | 'bankrupt'

export interface Settings {
  airlineName: string
  homeIata: string
  startYear: number
  endYear: number
  difficulty: number // 0..10
  minutesPerDay: number // 5..30
  trafficRights: TrafficRights
  openSkies: boolean // EU single market, EU-US and other open skies agreements
  historicEvents: boolean // oil crises, 9/11, ash cloud, COVID, ...
  realAirlines?: boolean // computer airlines are real airlines (KLM, Lufthansa, ...) instead of made-up ones
  /** Every player gets a computer airline on their own base (default on). Off: no computer airline is put on a player's base. */
  baseRival?: boolean
}

export type TrafficRights = 'realistic' | 'loose' | 'off'

/** Own buying rule for the level 3 fuel buyer: fix `share` of the use when the market price per kg is under `below`. */
export interface FuelRule {
  on: boolean
  below: number
  share: number
}

export interface FuelContract {
  id: string
  startDay: number
  endDay: number
  share: number // 0..1 of daily fuel use
  price: number // USD per kg, fixed
  result: number // money saved (+) or lost (-) so far versus the market price
  byAgent?: boolean
}

export type AgentKind = 'research' | 'cargoResearch' | 'maintenance' | 'fuel' | 'marketing' | 'price' | 'alliance'

export type LogoSymbol = 'initial' | 'star' | 'bird' | 'wave' | 'tulip' | 'globe' | 'swoosh' | 'crown' | 'none'

/** Your airline's look: colours of the plane and the logo on the tail (a symbol, or a picture you uploaded). */
export interface Livery {
  body: string // fuselage colour
  tail: string // tail fin colour, also the colour of your planes on the map
  accent: string // cheatline along the windows and the logo colour
  symbol: LogoSymbol
  logo?: string // uploaded picture as a small PNG data URL; replaces the symbol
  belly?: string // lower fuselage colour (painted editor); default = body
  engine?: string // engine colour; default grey
  /** Painted design: stripes, shapes, text and logos, bottom first. Without it the plane gets the classic look
   *  (a cheatline in the accent colour and the logo on the tail). */
  layers?: LiveryLayer[]
  brush?: string // free-hand paint on the fuselage, a PNG data URL stretched over the fuselage box
  engineBrush?: string // free-hand paint on the engines, one PNG stretched over every engine nacelle
  /** Own design for single aircraft types (by type id); other types fly the design above. */
  perType?: Record<string, Livery>
}

export type LiveryFont = 'sans' | 'serif' | 'script' | 'mono' | 'display'
export type LiveryShape = 'rect' | 'circle' | 'triangle'
export type LogoPlace = 'body' | 'tail' | 'engine'

/** A saved livery in the library. */
export interface LiveryDesign {
  id: string
  name: string
  livery: Livery
}

/** One element of a painted livery. Positions on the fuselage are shares of its length (x, from the nose) and height
 *  (y, from the top), so one design fits every aircraft type. Sizes are in fuselage heights. */
export type LiveryLayer =
  | { kind: 'stripe'; on: boolean; color: string; y: number; th: number; curve: number; x0: number; x1: number }
  | { kind: 'shape'; on: boolean; shape: LiveryShape; color: string; x: number; y: number; w: number; h: number; rot: number }
  | { kind: 'text'; on: boolean; text: string; font: LiveryFont; color: string; x: number; y: number; size: number }
  | { kind: 'logo'; on: boolean; place: LogoPlace; x: number; y: number; size: number; rot: number }
  /** Where the free brush paint (Livery.brush) sits among the layers; without one it goes on top. */
  | { kind: 'brush'; on: boolean }

export interface Agent {
  level: 1 | 2 | 3
  since: number
  last?: { day: number; routes: number; up: number; down: number } // price agent: its last round of changes
}

// ---------- subsidiary ----------
export type SubKind = 'budget' | 'regional'

export interface Subsidiary {
  name: string
  kind: SubKind
  color: string
  foundedDay: number
  readyDay: number
  reputation: number
  stars?: number
  /** Own painted livery; without it the subsidiary flies white with its colour on the tail. */
  livery?: Livery
}

/** One aircraft type in a reserve advice. */
export interface ReserveLine {
  typeId: string
  freighter: boolean
  flying: number // planes with a timetable
  have: number // reserves on the day of the advice
  advised: number
  covered: boolean // with the advice, most lost flights of this type are caught (maybe by a reserve of another type)
}

/** Reserve advice for one base. */
export interface ReserveAdvice {
  base: string
  sub: boolean // planes of the subsidiary only replace each other
  lines: ReserveLine[]
  lost: number // share of the flights that would be lost without any reserve
  now: number // share of those flights caught by the reserves on the day of the advice
  then: number // share caught when the advice is followed
}

/** Staff: salary level, reserve crew and satisfaction (0..100). */
export interface Staff {
  salary: 'low' | 'market' | 'high'
  reserve: number // reserve crew as a share of the crews needed, 0..0.2
  satisfaction: number
  lastBonus?: number // day of the last one-off bonus
  layoffUntil?: number // staff are upset about layoffs until this day
  fleetHist?: number[] // planes in service, one entry per month (last 12)
  strikeWarn?: number // day the unions warned of a strike
  strikeUntil?: number // your own staff strike until this day
}

export interface GameState {
  version: number
  settings: Settings
  day: number // days since 1 Jan of start year
  cash: number
  loan: number
  financeState: FinanceState
  financeDeadline: number
  reputation: number // 0..100
  stars?: number // 1..5 in half stars, from passengers' weekly ratings
  planes: Plane[]
  staff?: Staff
  /** Milestones reached: tiered ones hold their level, one-off ones the day (+1). */
  milestones?: Record<string, number>
  paxTotal?: number // passengers carried since the start
  punctual?: { month: number; sum: number; n: number; streak: number } // months in a row above 90% on time
  /** Subjects of the last passenger reviews (so they do not repeat at once). */
  recentReviews?: string[]
  /** Fleet families the crews are trained for (a new family costs a one-off entry fee). */
  families?: string[]
  menuNotice?: boolean
  /** The last advice bought from the reserve adviser, for the fleet of that day. */
  reserveReport?: { day: number; bases: ReserveAdvice[] }
  /** Fares on long routes were reset once to the 1.6.1.2 suggested fares. */
  longHaulReset?: boolean
  /** Second brand of your own airline (late game). */
  subsidiary?: Subsidiary
  /** Leases that reach their end are extended automatically instead of handed back. */
  leaseAutoExtend?: boolean
  /** Own training centre (late game). */
  training?: boolean
  /** Facilities being built. */
  projects?: { kind: 'mro' | 'training' | 'kitchen'; iata?: string; readyDay: number }[]
  routes: Route[]
  bases: Base[]
  usedMarket: UsedOffer[]
  events: ActiveEvent[]
  news: NewsItem[]
  ledger: LedgerDay[]
  /** Year the airline was founded (late joiners online): the starter deal follows the 737 of that year. */
  foundedYear?: number
  firstPlaneDeal: boolean
  regPrefix: string
  regCounter: number
  /** Own registration series per fleet family: start letters ("BAA") and how many have been handed out. */
  regSeries?: Record<string, { start: string; n: number }>
  templates: Template[]
  fuelIndex: number // market fuel price multiplier, wanders around 1
  fuelHistory: number[] // market price per kg, last 365 days
  fuelContracts: FuelContract[]
  fuelRule?: FuelRule
  agents: Partial<Record<AgentKind, Agent>>
  livery?: Livery
  /** Saved livery designs (free to keep, cost money only when painted on planes). */
  liveryLibrary?: LiveryDesign[]
  /** Day the current livery was introduced (none = since the start). */
  liveryFrom?: number
  /** A new livery that people still find exciting: extra demand that fades out. */
  liveryNew?: { start: number; effect: number }
  history?: MonthStat[] // one entry per month for the whole game
  marketingBudget?: number // marketing manager: share of ticket revenue it may spend, 0.005..0.05
  historicDone: string[]
  campaigns: Campaign[]
  loyalty: Loyalty | null
  cargoDivision: { name: string; openedDay: number } | null
  ai: AIAirline[]
  studies: Study[]
  maintThreshold?: number // the maintenance manager sends planes to heavy maintenance below this condition
  nextAi?: number
  alliances: Alliance[]
  playerAlliance: { id: string; since: number } | null
  codeshares: { aiId: string; since: number }[]
  /** Multiplayer: your open proposals and running codeshares with other players. The world keeps the full list. */
  deals?: PlayerDeal[]
  /** Multiplayer: news for other players, delivered as soon as the world takes your changes over. */
  mail?: PlayerMail[]
  nextId: number
  lastTickAt: number // real ms timestamp of last simulated day
  paused: boolean
  seed: number
  aiUsed?: string[] // real airline names that have been in this world (they do not come back)
  playerId?: string // multiplayer: this airline's user id (used as alliance leader)
  otherSlots?: Record<string, number> // multiplayer: weekly slots other players use per airport
  /** Multiplayer: what other players built at airports. Runways and a winter service belong to the airport, so
   *  everyone there profits; whoever built them is paid by the others. Filled in when the world is attached. */
  sharedWorks?: Record<string, SharedWorks>
}

/** An agreement between two players: proposed by one, running once the other said yes. */
export interface PlayerDeal {
  id: string
  kind: 'alliance' | 'codeshare'
  from: string // user id of who proposed it
  to: string
  day: number // proposed on
  alliance?: string // for an invitation: the alliance
  since?: number // codeshare: running since this day (none = not answered yet)
  /** Codeshare: passengers who changed between the two (both directions) and what each player earned, by user id. */
  last?: { pax: number; revenue: Record<string, number> }
  total?: { pax: number; revenue: Record<string, number> }
}

export interface PlayerMail {
  to: string
  key: string
  params: Record<string, string | number>
  leave?: boolean // the player is put out of their alliance
}

export interface SharedWorks {
  runwayBonus: number // metres added by other players
  extraRunways: number // extra runways built by other players
  runwayOwner?: string // airline name of a player who built an extra runway
  winter?: string // airline name of the player who runs the winter service
  building?: UpgradeKind[] // runway works or a winter service another player has under way
}

export type CampaignKind = 'route' | 'opening' | 'region' | 'brand' | 'sponsor' | 'event'

/** How big an event you organise at a destination. */
export type EventSize = 'small' | 'big' | 'mega'

export interface Campaign {
  id: string
  kind: CampaignKind
  target?: string // route id or country code
  startDay: number
  endDay: number
  effect: number // extra demand share, or reputation points
  cost: number
  extraPax: number // measured extra passengers
  byAgent?: boolean // started by the marketing manager
  size?: EventSize // for an event: its size (target is then the airport)
}

export interface Loyalty {
  name: string
  startedDay: number
  members: number
}

export interface AIRoute {
  to: string
  weekly: number
  since: number
  fare: number // price as a share of the market fare (1 = normal)
  profit: number // this month, running total
  revenue?: number // this month, running total
  lossMonths: number // months in a row with a loss
  pax?: number // passengers per day, both directions (last week)
  seats?: Partial<Record<ClassKey, number>> // another player's real seats per direction per day, per class
}

export type AITier = 'major' | 'mid' | 'small'

/** A computer airline with one hub. Few majors, more mid-size and small airlines. */
export interface AIAirline {
  id: string
  name: string
  color: string
  hub: string
  country: string
  tier: AITier
  lowCost: boolean
  strength: number // 0..1, quality and brand
  alliance: string | null
  routes: AIRoute[]
  cash: number
  founded: number // game day
  monthProfit?: number // last full month
  monthRevenue?: number // last full month
  human?: string // set when this is another player in a multiplayer world (their user id)
  player?: string // that player's login name, shown with a 👤
  stars?: number // a player's own rating; computer airlines get theirs from aiStars()
  fleet?: number // a player's real number of aircraft
}

export interface Alliance {
  id: string
  name: string
  color: string
  leader: string // 'player' or an AI id
  fee?: 'low' | 'normal' | 'high' // set by a player leader
  rule?: 'free' | 'noCompete' // noCompete: members stay off each other's hub routes
}

/** A market study of one city pair by the research agent. Numbers are passengers per day per direction. */
export interface Study {
  id: string
  from: string
  to: string
  startDay: number
  readyDay: number
  level: number
  result?: Cabin // whole market
  expect?: Cabin // what you could expect at the normal price
  error?: number // accuracy, e.g. 0.15 = within about 15%
}
