/** The game version players see. Bump the minor number (1.1, 1.2, ...) for every update and add a CHANGELOG entry at the top. */
export const VERSION = '1.0'

export interface ChangelogEntry {
  version: string
  date: string // yyyy-mm-dd
  nl: { title: string; items: string[] }[]
  en: { title: string; items: string[] }[]
}

export const CHANGELOG: ChangelogEntry[] = [
  {
    version: '1.0',
    date: '2026-12-15',
    nl: [
      {
        title: 'Het spel',
        items: [
          'Bouw je eigen luchtvaartmaatschappij op vanaf één vliegveld, in een startjaar naar keuze tussen 1937 en 2025, met 218 echte vliegtuigtypes die ouder en verouderd raken.',
          'Alleen spelen op je eigen apparaat, of online met maximaal 8 vrienden per wereld. Een startmenu laat je kiezen welke wereld je speelt.',
          'Routes, dienstregelingen, cabine-indeling, sjablonen, onderhoud, reservetoestellen, hubs met overstappers, vracht met een eigen vrachtdivisie en ombouw naar vrachtvliegtuig.',
          'Marketingcampagnes, een spaarprogramma, lounges, allianties en codeshares, verkeersrechten en open skies, en historische gebeurtenissen (aan of uit te zetten).',
          'Computermaatschappijen die met je concurreren, prijsoorlogen voeren, failliet gaan en nieuw beginnen, plus ranglijsten en sterren met recensies van passagiers.',
          'Agents die werk overnemen: prijsagent, marketingmanager, onderhoudsmanager, brandstofinkoper, marktonderzoek en alliantiemanager.',
        ],
      },
      {
        title: 'Weer en kaart',
        items: [
          'Hoge- en lagedrukgebieden die met de westenwind meetrekken, met wind die er zichtbaar omheen draait (L en H op de kaart).',
          'Koufronten met buien achter elk lagedrukgebied, zomeronweer boven de VS, Europa, China, Japan en Argentinië, en buien rond de evenaar. Buien geven vertraging en langere vliegtijden.',
          'Vliegtuigen vliegen in echte bochten om buien heen en gebruiken de straalstroom. Klik een route aan om de baan van vandaag te zien.',
          'Rustige windstreepjes op kruishoogte die blijven staan als je de kaart verschuift.',
          "Lichtjes van luchthavens en steden 's nachts, je eigen bases pulseren, en een zachte overgang tussen dag en nacht.",
          'Seizoensweer zoals orkanen, tyfoons, mist en sneeuw, en gebeurtenissen als cirkels op de kaart.',
        ],
      },
      {
        title: 'Huisstijl',
        items: [
          'Kies romp-, staart- en accentkleur en een symbool, of upload je eigen afbeelding als logo.',
          'Je vliegtuigen vliegen op de kaart in je staartkleur en je logo staat boven je bases en op de staart.',
          'Een nieuwe huisstijl kost geld (overschilderen per vliegtuig) en geeft tijdelijk 8% meer vraag. Een huisstijl die je lang houdt, maakt je frequent flyers trouwer.',
        ],
      },
      {
        title: 'Overzicht',
        items: [
          'Nieuw tabblad Grafieken met omzet, kosten, winst, passagiers, bezetting, kas en vloot per maand, plus je beste en zwakste routes.',
          'Donkere modus, een telefoonweergave en Nederlands of Engels.',
        ],
      },
    ],
    en: [
      {
        title: 'The game',
        items: [
          'Build your own airline from one airport, in any start year from 1937 to 2025, with 218 real aircraft types that age and become outdated.',
          'Play alone on your own device, or online with up to 8 friends per world. A start menu lets you pick which world to play.',
          'Routes, timetables, cabin layouts, templates, maintenance, spare aircraft, hubs with transfer passengers, cargo with its own freighter division and freighter conversions.',
          'Marketing campaigns, a loyalty programme, lounges, alliances and codeshares, traffic rights and open skies, and historic events (can be switched off).',
          'Computer airlines that compete with you, start price wars, go bankrupt and start anew, plus rankings and passenger stars with reviews.',
          'Agents that take work off your hands: price agent, marketing manager, maintenance manager, fuel buyer, market research and alliance manager.',
        ],
      },
      {
        title: 'Weather and map',
        items: [
          'Highs and lows that drift with the westerlies, with wind visibly turning around them (L and H on the map).',
          'Cold fronts with showers behind every low, summer storms over the US, Europe, China, Japan and Argentina, and showers around the equator. Showers cause delays and longer flights.',
          'Planes fly real curves around showers and use the jet stream. Click a route to see today\'s track.',
          'Calm wind streaks at cruise level that stay in place while you pan the map.',
          'Airport and city lights at night, your own bases pulse, and a soft twilight between day and night.',
          'Seasonal weather such as hurricanes, typhoons, fog and snow, and events as circles on the map.',
        ],
      },
      {
        title: 'Livery',
        items: [
          'Choose fuselage, tail and accent colours and a symbol, or upload your own picture as a logo.',
          'Your planes fly in your tail colour on the map and your logo sits above your bases and on the tail.',
          'A new livery costs money (repainting every aircraft) and gives 8% more demand for a while. Keeping a livery for years makes your frequent flyers more loyal.',
        ],
      },
      {
        title: 'Overview',
        items: [
          'New Charts tab with revenue, costs, profit, passengers, load factor, cash and fleet per month, plus your best and weakest routes.',
          'Dark mode, a phone layout and Dutch or English.',
        ],
      },
    ],
  },
]
