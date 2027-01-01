/** The game version players see. Bump the minor number (1.5, 1.6, ...) for big gameplay updates and the patch number (1.4.1, 1.4.2, ...) for small fixes and add a CHANGELOG entry at the top. */
export const VERSION = '1.6.4.4'

export interface ChangelogEntry {
  version: string
  date: string // yyyy-mm-dd
  nl: { title: string; items: string[] }[]
  en: { title: string; items: string[] }[]
}

export const CHANGELOG: ChangelogEntry[] = [
  {
    version: '1.6.4.4',
    date: '2027-01-01',
    nl: [
      { title: 'Vracht', items: [
        'Bij elke route zie je nu een schatting van de vrachtvraag, hoeveel daarvan voor jou haalbaar is en hoe vol je laadruimte zit.',
        'Nieuwe agent: de vrachtonderzoeker. Hij maakt die schatting nauwkeuriger (van ±40% naar ±20, 10 of 3%) en zegt hoeveel vluchten je een vrachttoestel vol krijgt.',
        'Fix: de echte vraag (ook van passagiers) kon soms net buiten de getoonde marge vallen.',
      ] },
    ],
    en: [
      { title: 'Cargo', items: [
        'Every route now shows an estimate of the cargo demand, how much of it you could win and how full your cargo space is.',
        'New agent: the cargo researcher. Makes that estimate more accurate (from ±40% to ±20, 10 or 3%) and tells you how many flights fill a freighter.',
        'Fix: the real demand (passengers too) could sometimes fall just outside the range shown.',
      ] },
    ],
  },
  {
    version: '1.6.4.3',
    date: '2026-12-30',
    nl: [
      { title: 'Chat', items: [
        'Kom je terug, dan zie je bij Chat hoeveel berichten je gemist hebt. Gelezen op je telefoon is ook gelezen op je computer.',
      ] },
    ],
    en: [
      { title: 'Chat', items: [
        'When you come back, Chat shows how many messages you missed. Read on your phone is also read on your computer.',
      ] },
    ],
  },
  {
    version: '1.6.4.2',
    date: '2026-12-29',
    nl: [
      { title: 'Agents en campagnes', items: [
        'De prijsagent zoekt nu de prijs die het meeste oplevert. Hij verlaagt prijzen niet meer als dat geen extra reizigers brengt, en schommelt niet meer.',
        'De marketingmanager wacht tot de prijsagent klaar is met een route en start alleen acties die zich terugverdienen.',
        'Een route-, openings- of regiocampagne brengt nu echt het beloofde aantal extra reizigers, zolang er stoelen vrij zijn.',
      ] },
    ],
    en: [
      { title: 'Agents and campaigns', items: [
        'The price agent now looks for the fare that earns the most. It no longer cuts fares when that brings no extra travellers, and no longer swings up and down.',
        'The marketing manager waits until the price agent is done with a route and only starts campaigns that pay back.',
        'A route, launch or regional campaign now really brings the promised extra travellers, as long as there are free seats.',
      ] },
    ],
  },
  {
    version: '1.6.4.1',
    date: '2026-12-29',
    nl: [
      { title: 'Vliegtuigen kopen', items: [
        'Je kunt nu tot 100 vliegtuigen van één type tegelijk kopen of leasen (was 30).',
        'Een grote bestelling geeft één nieuwsbericht in plaats van één per vliegtuig.',
      ] },
    ],
    en: [
      { title: 'Buying aircraft', items: [
        'You can now buy or lease up to 100 aircraft of one type at once (was 30).',
        'A large order gives one news item instead of one per aircraft.',
      ] },
    ],
  },
  {
    version: '1.6.4',
    date: '2026-12-24',
    nl: [
      { title: 'Samen spelen', items: [
        'Nodig een andere speler uit voor je alliantie: die krijgt een voorstel en zegt zelf ja of nee.',
        'Sluit een codeshare met een andere speler. Reizigers stappen over tussen jullie vluchten, op jullie bases en op bestemmingen waar jullie allebei vliegen. Ze vullen lege stoelen en jullie delen de ticketprijs naar afstand.',
        'Leidt een speler de alliantie, dan betaal je als lid de contributie die de leider kiest, en de leider krijgt dat geld.',
      ] },
      { title: 'Routes', items: [
        'Op elke route zie je een grafiek met winst en bezetting per maand, over de laatste twee jaar.',
      ] },
    ],
    en: [
      { title: 'Playing together', items: [
        'Invite another player to your alliance: they get a proposal and say yes or no.',
        'Sign a codeshare with another player. Travellers connect between your flights, at your bases and at destinations you both fly to. They fill empty seats and you split the fare by distance.',
        'When a player leads the alliance, members pay the fee that leader sets, and the leader receives it.',
      ] },
      { title: 'Routes', items: [
        'Every route shows a chart with profit and load per month, over the last two years.',
      ] },
    ],
  },
  {
    version: '1.6.3.1',
    date: '2026-12-24',
    nl: [
      { title: 'Online spelen', items: [
        'Het spel gebruikt online veel minder data: je krijgt alleen nog wat er veranderd is, niet steeds je hele spel.',
        'Je spel controleert zelf of het gelijk loopt met de server en herstelt zich als dat niet zo is.',
      ] },
    ],
    en: [
      { title: 'Playing online', items: [
        'The game uses far less data online: you only get what changed, not your whole game every time.',
        'Your game checks by itself that it matches the server, and repairs itself when it does not.',
      ] },
    ],
  },
  {
    version: '1.6.3',
    date: '2026-12-24',
    nl: [
      { title: 'Menu en lijsten', items: [
        'Vijf hoofdgroepen in plaats van 16 tabbladen: Overzicht, Vloot, Netwerk, Markt en Bedrijf.',
        'Vliegtuig indelen: zoek op registratie of type en zie meteen welke toestellen passen en hoeveel uur ze vrij hebben.',
        'Een route kiezen bij een vliegtuig werkt nu op dezelfde manier.',
        'Overzicht heeft een takenlijst met een knop naar de plek waar je het oplost.',
        'Verkopen, teruggeven en een route sluiten vragen om een tweede klik.',
      ] },
      { title: 'Sneller', items: [
        'Een speldag wordt bij een grote vloot ongeveer drie keer zo snel berekend.',
        'Was je weg? Dan zie je een voortgangsbalk en daarna een kort verslag.',
      ] },
      { title: 'Cijfers', items: [
        'Omzet telt nu alles mee, ook vracht en verkoop aan boord. Omzet min kosten is de winst.',
        'Bij Routes zie je wat er na de routewinst nog afgaat, zoals lease, kantoor en belasting.',
        'Markt, stoelen en bezetting per klasse staan samen in één tabel.',
      ] },
    ],
    en: [
      { title: 'Menu and lists', items: [
        'Five main groups instead of 16 tabs: Overview, Fleet, Network, Market and Company.',
        'Assigning an aircraft: search by registration or type and see at once which aircraft fit and how many hours they have free.',
        'Choosing a route for an aircraft now works the same way.',
        'Overview has a to-do list with a button to the place where you can fix it.',
        'Selling or returning an aircraft and closing a route ask for a second click.',
      ] },
      { title: 'Faster', items: [
        'With a large fleet, a game day is calculated about three times as fast.',
        'Been away? You see a progress bar and then a short report.',
      ] },
      { title: 'Numbers', items: [
        'Revenue now counts everything, including cargo and on-board sales. Revenue minus costs is the profit.',
        'Routes shows what still comes off the route profit, such as leases, office and tax.',
        'Market, seats and load per class are together in one table.',
      ] },
    ],
  },
  {
    version: '1.6.2.3',
    date: '2026-12-23',
    nl: [{ title: 'Brandstofinkoper', items: [
      'Alle niveaus kijken nu naar de normale prijs en tellen de opslag mee. Dat geeft minder verlies.',
      'Niveau 3 heeft een nieuw vinkje bij Agents: stel zelf in onder welke prijs hij inkoopt en hoeveel procent van je verbruik hij vastlegt.',
      'Niveau 3 vult nog steeds aan vlak voor een historische oliecrisis.',
    ] }],
    en: [{ title: 'Fuel buyer', items: [
      'All levels now look at the normal price and count the premium. That means fewer losses.',
      'Level 3 has a new checkbox under Agents: set the price below which it buys and what share of your fuel use it fixes.',
      'Level 3 still tops up right before a historic oil crisis.',
    ] }],
  },
  {
    version: '1.6.2.2',
    date: '2026-12-23',
    nl: [{ title: 'Reservetoestellen', items: ['Een vrije reserve neemt nu ook de volgende vlucht over van een toestel dat te laat is, bijvoorbeeld door het weer. Zo werkt de vertraging niet de hele dag door.'] }],
    en: [{ title: 'Reserve aircraft', items: ['A free reserve now also takes over the next flight of an aircraft that runs late, for example through weather. The delay no longer carries on all day.'] }],
  },
  {
    version: '1.6.2.1',
    date: '2026-12-23',
    nl: [{ title: 'Reserveadviseur', items: [
      'Nieuw bij Vloot: vraag de reserveadviseur voor €100.000 hoeveel reserves je nodig hebt, per basis en vliegtuigtype. Het advies geldt voor je vloot van dat moment.',
      'Reservetoestellen vallen nu ook in bij groot onderhoud, niet alleen bij een defect.',
      'Een reserve die zelf in groot onderhoud is geweest, wordt daarna weer reserve.',
    ] }],
    en: [{ title: 'Reserve adviser', items: [
      'New under Fleet: ask the reserve adviser for €100,000 how many reserves you need, per base and aircraft type. The advice is for your fleet at that moment.',
      'Reserve aircraft now also step in during heavy maintenance, not only after a breakdown.',
      'A reserve that has been in heavy maintenance itself becomes a reserve again afterwards.',
    ] }],
  },
  {
    version: '1.6.2',
    date: '2026-12-23',
    nl: [{ title: 'Vliegvelden in 3D', items: [
      'Nieuwe, gedetailleerde 3D-modellen voor alle vliegtuigtypes, in je eigen huisstijl.',
      'Nieuwe terminals met slurven, hangar, brandweerkazerne, hotel, parkeergarage, vrachtloods en voertuigen.',
      'Mooiere wegen, gras, bomen en lucht, en verlichte ramen in het donker.',
      'Elk vliegveld heeft nu zijn eigen dorpen en boerderijen in de omgeving.',
      'Andere maatschappijen vliegen op de plattegrond met types die bij het jaar passen.',
      'Loopt het niet vlot op je telefoon? Zet in het menu "Plattegrond bij vliegvelden tonen" uit.',
    ] }],
    en: [{ title: 'Airports in 3D', items: [
      'New, detailed 3D models for every aircraft type, in your own livery.',
      'New terminals with jet bridges, hangar, fire station, hotel, parking garage, cargo shed and vehicles.',
      'Better roads, grass, trees and sky, and lit windows after dark.',
      'Every airport now has its own villages and farms around it.',
      'Other airlines on the airport plan fly types that fit the year.',
      'Not running smoothly on your phone? Switch off "Show the plan at airports" in the menu.',
    ] }],
  },
  {
    version: '1.6.1.9',
    date: '2026-12-23',
    nl: [{ title: 'Vliegvelden', items: ['Je kunt nu een extra baan bouwen (of een baan verlengen) terwijl je hub, terminal, lounge of winterdienst in aanbouw is, en andersom.', 'Slots per vliegveld volgen nu de echte drukte: Atlanta gaat van 1.500 naar 8.700 per week, Savannah naar 600. Vluchten die je al hebt, blijven gewoon vliegen.'] }],
    en: [{ title: 'Airports', items: ['You can now build an extra runway (or extend one) while your hub, terminal, lounge or winter service is under construction, and the other way round.', 'Slots per airport now follow real traffic: Atlanta goes from 1,500 to 8,700 a week, Savannah to 600. Flights you already have keep flying.'] }],
  },
  {
    version: '1.6.1.8',
    date: '2026-12-22',
    nl: [{ title: 'Vracht', items: ['Fix: de tip van de marktonderzoeker bij vrachttoestellen kijkt nu naar de vrachtvraag en de vrachtruimte die je al op de route hebt.'] }],
    en: [{ title: 'Cargo', items: ["Fix: the market researcher's tip for freighters now looks at cargo demand and the cargo space you already fly on the route."] }],
  },
  {
    version: '1.6.1.7',
    date: '2026-12-22',
    nl: [{ title: 'Vloot en onderhoud', items: ['Sorteer je toestellen op inzet, conditie, leeftijd, type of registratie (laagste of hoogste eerst). Je keuze wordt onthouden.'] }],
    en: [{ title: 'Fleet and maintenance', items: ['Sort your planes by usage, condition, age, type or registration (lowest or highest first). Your choice is remembered.'] }],
  },
  {
    version: '1.6.1.6',
    date: '2026-12-18',
    nl: [{ title: 'Levertijd', items: ['Kleine regionale toestellen (turboprops, regionale jets, BAe 146/Avro, Fokker 70/100): eerste na 2 weken, daarna elke week één.'] }],
    en: [{ title: 'Delivery', items: ['Small regional aircraft (turboprops, regional jets, BAe 146/Avro, Fokker 70/100): first after 2 weeks, then one every week.'] }],
  },
  {
    version: '1.6.1.5',
    date: '2026-12-18',
    nl: [{ title: 'Huisstijl', items: ['Kwastverf is een eigen laag (🖌 Kwastverf): schuif hem met ▲▼ boven of onder je strepen. Nieuwe verf begint onder de strepen.'] }],
    en: [{ title: 'Livery', items: ['Brush paint is its own layer (🖌 Brush paint): move it above or below your stripes with ▲▼. New paint starts under the stripes.'] }],
  },
  {
    version: '1.6.1.4',
    date: '2026-12-18',
    nl: [{ title: 'Passagiers', items: [
      'Met een normaal product vliegt nu bijna de hele markt op een route; die verdeel je alleen met de concurrenten.',
      'Alleen een slecht aanbod (te duur, weinig vluchten, zwak product) laat reizigers thuisblijven.',
      'Klassen die je niet aanbiedt (bijvoorbeeld business) blijven wel buiten je bereik.',
    ] }],
    en: [{ title: 'Passengers', items: [
      'With a normal product nearly the whole market on a route now flies; you only share it with your competitors.',
      'Only a poor offer (too dear, few flights, weak product) makes travellers stay home.',
      'Classes you do not offer (business, for example) stay out of reach.',
    ] }],
  },
  {
    version: '1.6.1.3',
    date: '2026-12-18',
    nl: [{ title: 'Huisstijl', items: [
      'Motoren beschilder je nu los met de kwast; het komt op alle motoren.',
      'Eigen ontwerp per vliegtuigtype: zet het vinkje aan boven de tekening.',
      'Nieuwe modellen: 747 met bult en A380 als dubbeldekker.',
    ] }, { title: 'Registraties', items: [
      'Eigen registratiereeks per vliegtuigfamilie (Menu), bijvoorbeeld 747\'s vanaf N-BAA.',
    ] }, { title: 'Orkanen', items: [
      'Orkanen, tyfoons en cyclonen ontstaan alleen nog aan de kust, niet meer diep in het binnenland.',
      'Boven land worden ze zwakker en na twee dagen zijn ze uitgeraasd.',
      'Boven ongeveer 41° noord of zuid gaan ze verder als gewone storm.',
      'Vliegtuigen vliegen om een orkaan heen in plaats van erdoorheen.',
    ] }],
    en: [{ title: 'Livery', items: [
      'Paint the engines separately with the brush; it goes on every engine.',
      'Own design per aircraft type: tick the box above the drawing.',
      'New models: 747 with its hump and the A380 double decker.',
    ] }, { title: 'Registrations', items: [
      'Own registration series per aircraft family (Menu), for example 747s from N-BAA.',
    ] }, { title: 'Hurricanes', items: [
      'Hurricanes, typhoons and cyclones now only form on the coast, no longer deep inland.',
      'Over land they weaken and die out after two days.',
      'Beyond about 41° north or south they carry on as an ordinary storm.',
      'Planes fly round a hurricane instead of through it.',
    ] }],
  },
  {
    version: '1.6.1.2',
    date: '2026-12-18',
    nl: [{ title: 'Lange vluchten', items: [
      'Meer reizigers op lange routes: de vraag daalt pas na 5.000 km, en minder hard.',
      'Op lange vluchten meer business- en first-reizigers.',
      'Richtprijs vanaf 6.000 km: premium 2x, business 5,5x, first 9x economy (tussen 2.000 en 6.000 km loopt het geleidelijk op).',
      'Eenmalig: je ticketprijzen op routes boven 4.000 km staan op de nieuwe richtprijs.',
    ] }],
    en: [{ title: 'Long-haul flights', items: [
      'More travellers on long routes: demand only drops after 5,000 km, and more gently.',
      'More business and first class travellers on long flights.',
      'Suggested fare from 6,000 km: premium 2x, business 5.5x, first 9x economy (rising gradually between 2,000 and 6,000 km).',
      'One time: your fares on routes over 4,000 km are set to the new suggested fare.',
    ] }],
  },
  {
    version: '1.6.1.1',
    date: '2026-12-17',
    nl: [{ title: 'Fix', items: ['Getalvelden (aantal toestellen, prijzen, vluchten, jaartallen) kun je nu leegmaken en opnieuw typen.'] }],
    en: [{ title: 'Fix', items: ['Number fields (plane count, fares, flights, years) can now be cleared and retyped.'] }],
  },
  {
    version: '1.6.1',
    date: '2026-12-17',
    nl: [
      { title: 'Ticketprijzen', items: [
        'Normale ticketprijzen 5% lager.',
        'Tot 20% boven de normale prijs boekt bijna iedereen nog; daarboven haken reizigers snel af.',
        'Goede service aan boord (eten, entertainment, beenruimte) schuift die grens op tot +50%.',
        'Knop "Alle ticketprijzen naar richtprijs" bij Routes, en "Naar richtprijs" per route.',
        'Staan je prijzen veel hoger? Zet ze terug, anders blijven je vliegtuigen leeg.',
      ] },
      { title: 'Online', items: [
        'Account maken kan zonder code.',
        'Lijst met alle werelden (🔒): vraag de oprichter om toestemming, met een berichtje erbij.',
        'De oprichter krijgt een melding en kan toelaten of weigeren.',
      ] },
    ],
    en: [
      { title: 'Fares', items: [
        'Normal fares 5% lower.',
        'Up to 20% above the normal fare nearly everyone still books; above it travellers drop out fast.',
        'Good service on board (meals, entertainment, legroom) moves that mark up to +50%.',
        'Button "All fares to suggested fare" under Routes, and "To suggested fare" per route.',
        'Fares set much higher? Reset them, or your planes stay empty.',
      ] },
      { title: 'Online', items: [
        'You can make an account without a code.',
        'List of all worlds (🔒): ask the founder for permission, with a short message.',
        'The founder gets a notice and can let you in or refuse.',
      ] },
    ],
  },
  {
    version: '1.6.0.1',
    date: '2026-12-17',
    nl: [{ title: 'Vloot', items: ['In de vlootlijst staat nu "Inzet" en "Conditie" bij de twee percentages.'] }],
    en: [{ title: 'Fleet', items: ['The fleet list now labels the two percentages "Usage" and "Condition".'] }],
  },
  {
    version: '1.6',
    date: '2026-12-17',
    nl: [
      { title: 'Livery-editor', items: [
        'Ontwerp je livery als in een tekenprogramma: emmer, kwast, gum, strepen, vormen, tekst en logo\'s.',
        'Logo\'s op romp, staart en motoren; elke laag aan/uit en verschuifbaar.',
        'Snelstart-sjablonen en voorbeeld op meerdere toesteltypes.',
        'Bibliotheek met tot 10 ontwerpen (gratis bewaren).',
        'Speciale livery op losse toestellen: 1 extra bij 25, 75 en 150 toestellen.',
        'Dochtermaatschappij krijgt een eigen livery.',
        'Kleine plaatjes in je livery bij routes, vloot, kopen en profielen.',
      ] },
      { title: 'Vliegvelden', items: [
        'Plattegrond op elke vliegveldkaart: echte banen, eigen terminal per vliegveld.',
        'Je toestellen landen, taxiën, staan aan de gate en vertrekken, in je livery en met een eigen model per soort toestel; anderen in grijs.',
        'Baan in gebruik volgt de wind.',
        '3D-weergave met draaibare camera (2D blijft standaard).',
        'Je upgrades zijn te zien: langere en extra banen, eigen terminal, lounge, winterdienst, hangar, keuken.',
        'Echte baanmarkeringen, hold short bars, donkere daken met ramen en installaties.',
        '3D-modellen van sneeuwploegen, cateringwagens, hangar, winterdepot, keuken en vier soorten verkeerstorens.',
        'Bouwplaatsen staan nooit meer op banen, taxibanen of gebouwen.',
        'Brandstofopslag met tanks, tankwagens onder de vleugel aan de gate, bomen en wegen aan de landzijde.',
        '\'s Nachts baan- en taxibaanverlichting in de echte kleuren en lichtmasten op het platform.',
        'Brandweerkazerne met rode crashtenders, vrachtloodsen met eigen taxibaan en vrachtvliegtuigen.',
        'Parkeerterrein vol auto\'s, parkeergarage, hotel en toegangsweg.',
        'Sloten en vijvers rond het veld; sneeuw op daken en gras als het sneeuwt.',
        'Meer ruimte op de taxibaan achter geparkeerde toestellen.',
        'Wegen naar alle gebouwen; dienstbanen naar taxibaan en platform.',
        'Omgeving: hek om het veld, akkers, weilanden, bosjes en een dorp aan de toegangsweg.',
      ] },
      { title: 'Balans', items: [
        'Verkoopkosten: 9% van de tickets naar reisbureaus en boekingssysteem, na 1995 dalend tot 3% in 2005.',
        'Echte baanlengtes: elk vliegveld heeft de lengte van zijn langste echte baan.',
        'Meer kantoor- en grondpersoneel per toestel (hoofdkantoor, verzekering, IT, management), groeit mee met je vloot; hogere afhandeling per passagier.',
      ] },
    ],
    en: [
      { title: 'Livery editor', items: [
        'Design your livery like in a paint program: bucket, brush, eraser, stripes, shapes, text and logos.',
        'Logos on fuselage, tail and engines; every layer can be switched off and moved.',
        'Quick-start templates and previews on several aircraft types.',
        'Library with up to 10 designs (free to keep).',
        'Special livery on single planes: one more at 25, 75 and 150 planes.',
        'Subsidiary gets its own livery.',
        'Small pictures in your livery at routes, fleet, buy and profiles.',
      ] },
      { title: 'Airports', items: [
        'Airport plan on every airport card: real runways, own terminal per airport.',
        'Your planes land, taxi, park and leave, in your livery with a model per kind of aircraft; others in grey.',
        'Runway in use follows the wind.',
        '3D view with a camera you can turn (2D stays the default).',
        'Your upgrades show: longer and extra runways, own terminal, lounge, winter service, hangar, kitchen.',
        'Real runway markings, hold short bars, dark roofs with windows and units.',
        '3D models of snow ploughs, catering trucks, hangar, winter depot, kitchen and four kinds of control tower.',
        'Building sites never stand on runways, taxiways or buildings any more.',
        'Fuel farm with tanks, tank trucks under the wing at the gate, trees and roads landside.',
        'At night runway and taxiway lights in their real colours, and floodlight masts on the apron.',
        'Fire station with red crash tenders, cargo sheds with their own taxiway and freighters.',
        'Car park full of cars, parking garage, hotel and access road.',
        'Ditches and ponds round the field; snow on roofs and grass when it snows.',
        'More room on the taxi lane behind parked planes.',
        'Roads to every building; service lanes to the taxiways and apron.',
        'Surroundings: fence round the field, farmland, meadows, woods and a village on the access road.',
      ] },
      { title: 'Balance', items: [
        'Sales costs: 9% of tickets to travel agents and booking systems, falling after 1995 to 3% in 2005.',
        'Real runway lengths: every airport has the length of its longest real runway.',
        'More office and ground staff per aircraft (head office, insurance, IT, management), growing with your fleet; higher handling per passenger.',
      ] },
    ],
  },
  {
    version: '1.5.2.2',
    date: '2026-12-16',
    nl: [{ title: 'Nieuws', items: ['Weerberichten verdwijnen na 2 weken uit het nieuws, zodat belangrijker nieuws zichtbaar blijft.'] }],
    en: [{ title: 'News', items: ['Weather reports leave the news after 2 weeks, so more important news stays visible.'] }],
  },
  {
    version: '1.5.2.1',
    date: '2026-12-16',
    nl: [{ title: 'Nieuw', items: ['Wereldnieuws meldt online wanneer een speler 👤 vliegtuigen koopt of least.'] }],
    en: [{ title: 'New', items: ['Online, the world news reports when a player 👤 buys or leases aircraft.'] }],
  },
  {
    version: '1.5.2',
    date: '2026-12-16',
    nl: [{ title: 'Opgelost', items: ['Online: leasen of kopen van een type dat je al vloog werd soms geweigerd (werelden van vóór 1.5).', 'Leasebedrag onder de knop telt nu de omscholing voor een nieuwe familie mee.'] }],
    en: [{ title: 'Fixed', items: ['Online: leasing or buying a type you already flew was sometimes refused (worlds from before 1.5).', 'Lease amount under the button now includes the conversion for a new family.'] }],
  },
  {
    version: '1.5.1',
    date: '2026-12-16',
    nl: [{ title: 'Nieuw', items: ['Per klasse op elke route: stoelen, passagiers, bezetting en markt.', 'Vraagschatting altijd per klasse (±40% zonder onderzoeker, ±20/10/3% met).'] }],
    en: [{ title: 'New', items: ['Per class on every route: seats, passengers, load and market.', 'Demand estimate always per class (±40% without researcher, ±20/10/3% with).'] }],
  },
  {
    version: '1.5',
    date: '2026-12-16',
    nl: [
      { title: 'Profielen en meekijken', items: ['Elke airline heeft een profiel met vloot, routes, prijzen, omzet, winst en badges. Geheim blijven: bezetting, kas, agents en bestellingen.', 'Meekijken: zie de kaart van een andere airline, met één klik terug.'] },
      { title: 'Vlootfamilies', items: ['Grotere families zijn goedkoper (tot 30% op onderhoud, 10% op crew).', 'Elke nieuwe familie na je eerste kost eenmalig omscholing (€0,5 tot €30 mln).'] },
      { title: 'Personeel', items: ['Kies salaris (85/100/115%) en reservecrew. Ontevreden personeel kan staken.'] },
      { title: 'Beenruimte en schoonmaak', items: ['Minder stoelen = meer beenruimte, betere reviews en iets hogere prijzen.', 'Schoonmaakcontract per basis (1 tot 3 jaar), verlengt vanzelf met 1 jaar.'] },
      { title: 'Reviews, nieuws en badges', items: ['Gevarieerdere reviews en wereldnieuws.', 'Badges en mijlpalen voor vloot, bestemmingen, passagiers en meer.'] },
      { title: 'Hulp', items: ['Rondleiding voor nieuwe spelers en een ?-knop voor uitleg bij alles.'] },
    ],
    en: [
      { title: 'Profiles and watching', items: ['Every airline has a profile with fleet, routes, fares, revenue, profit and badges. Load, cash, agents and orders stay secret.', 'Watching: see another airline\'s map, one click back.'] },
      { title: 'Fleet families', items: ['Bigger families are cheaper (up to 30% off maintenance, 10% off crew).', 'Every new family after your first costs a one-off conversion (€0.5M to €30M).'] },
      { title: 'Staff', items: ['Choose pay (85/100/115%) and reserve crew. Unhappy staff may strike.'] },
      { title: 'Legroom and cleaning', items: ['Fewer seats = more legroom, better reviews and slightly higher fares.', 'Cleaning contract per base (1 to 3 years), renews itself for 1 year.'] },
      { title: 'Reviews, news and badges', items: ['More varied reviews and world news.', 'Badges and milestones for fleet, destinations, passengers and more.'] },
      { title: 'Help', items: ['Guided tour for new players and a ? button that explains everything.'] },
    ],
  },
  {
    version: '1.4.7',
    date: '2026-12-16',
    nl: [
      {
        title: 'Cyclonen, orkanen en tyfoons zien er echt uit',
        items: [
          'Een tropische storm heeft nu zijn eigen weerbeeld: een rustig oog, een ring van onweersbuien daaromheen en drie of vier spiraalbanden die naar binnen draaien (tegen de klok in op het noordelijk halfrond, met de klok mee op het zuidelijk).',
          'Hij is een eigen lagedrukgebied met een L op de kaart, en de wind op kruishoogte draait er hard omheen. Gewone buien in de buurt maken plaats voor de storm.',
          'Vliegtuigen vliegen om de banden heen, net als om andere onweersbuien.',
        ],
      },
      {
        title: 'Elk weerbericht klopt met de kaart',
        items: [
          'Storm: een diep lagedrukgebied (L) net ten noorden ervan, met fronten en harde wind eromheen.',
          'Onweer: een cluster onweersbuien met bliksem, het felst laat in de middag; boven de Amerikaanse vlakten als een buienlijn die naar het oosten trekt.',
          'Moesson: een breed regengebied met onweersbuien erin. De pruimenregen bij Shanghai en Tokio is een lange oost-west band.',
          'IJzel: een roze band van onderkoelde regen langs een front.',
          'Mist: een grijze waas, het dikst in de ochtend.',
          'Zandstorm: een bruine stofwolk die met de wind meedrijft.',
          'Harde wind (Mistral, Bora, Föhn, Santa Ana, Kaapse dokter...): de wind op de kaart waait daar hard in de echte richting.',
        ],
      },
    ],
    en: [
      {
        title: 'Cyclones, hurricanes and typhoons look real',
        items: [
          'A tropical storm now has its own weather: a calm eye, a ring of thunderstorms round it and three or four spiral bands curling inwards (anticlockwise in the northern hemisphere, clockwise in the southern).',
          'It is a low of its own with an L on the map, and the wind at cruising height turns hard round it. Ordinary showers nearby make way for the storm.',
          'Aircraft fly round the bands, like round other thunderstorms.',
        ],
      },
      {
        title: 'Every weather report matches the map',
        items: [
          'Gale: a deep low (L) just poleward of it, with fronts and strong winds round it.',
          'Thunder: a cluster of thunderstorms with lightning, worst late in the afternoon; over the US plains a squall line moving east.',
          'Monsoon: a wide area of rain with thunderstorms in it. The plum rain near Shanghai and Tokyo is one long east-west band.',
          'Freezing rain: a pink band of freezing rain along a front.',
          'Fog: a grey veil, thickest in the morning.',
          'Sandstorm: a brown dust cloud drifting with the wind.',
          'Strong winds (Mistral, Bora, Föhn, Santa Ana, Cape Doctor...): the wind on the map blows hard there in the real direction.',
        ],
      },
    ],
  },
  {
    version: '1.4.6',
    date: '2026-12-16',
    nl: [
      {
        title: 'Marktonderzoeker duurder',
        items: [
          'De marktonderzoeker kost nu meer, want hij maakt de vraag op al je routes nauwkeurig. Per maand: niveau 1 €36.000 + €450 per toestel, niveau 2 €135.000 + €1.400 per toestel, niveau 3 €360.000 + €3.000 per toestel.',
        ],
      },
      {
        title: 'Ranglijsten: omzet en winst',
        items: ['Twee nieuwe ranglijsten: omzet per maand en winst per maand (de laatste volle maand), voor jou, de computermaatschappijen en andere spelers.'],
      },
      {
        title: 'Nieuw: evenementen organiseren',
        items: [
          'Nieuwe campagne Evenement in Marketing: organiseer een evenement in een stad waar je vliegt, ook op je thuisbasis.',
          'Klein evenement: +20% vraag van en naar de stad, 14 dagen, €250.000. Groot evenement: +40%, 10 dagen, €1,5 mln. Mega-evenement: +100%, 20 dagen, €12 mln, hooguit 2 keer per jaar per stad.',
          'Iedere maatschappij die erheen vliegt profiteert, ook andere spelers. Het evenement staat als oranje cirkel op de kaart, met wie het organiseert.',
        ],
      },
      {
        title: 'Andere spelers onder Concurrentie',
        items: ['Het overzicht heet nu Maatschappijen en toont ook de andere spelers (👤), één kaart per speler, ook als ze nog niet vliegen. Ze vallen onder klein, middelgroot (vanaf 15 toestellen) of groot (vanaf 60) en groeien mee.'],
      },
      {
        title: 'Betere foto van de 727-200',
        items: ['De Boeing 727-200 toont nu een foto van het hele toestel in plaats van alleen de neus.'],
      },
    ],
    en: [
      {
        title: 'Market researcher costs more',
        items: [
          'The market researcher now costs more, because it makes demand accurate on all your routes. Per month: level 1 €36,000 + €450 per aircraft, level 2 €135,000 + €1,400 per aircraft, level 3 €360,000 + €3,000 per aircraft.',
        ],
      },
      {
        title: 'Rankings: revenue and profit',
        items: ['Two new rankings: revenue per month and profit per month (the last full month), for you, the computer airlines and other players.'],
      },
      {
        title: 'New: organise events',
        items: [
          'New campaign Event in Marketing: organise an event in a city you fly to, your home base too.',
          'Small event: +20% demand to and from the city, 14 days, €250,000. Big event: +40%, 10 days, €1.5 million. Mega event: +100%, 20 days, €12 million, at most twice a year per city.',
          'Every airline that flies there benefits, other players too. The event shows as an orange circle on the map, with who organised it.',
        ],
      },
      {
        title: 'Other players under Competition',
        items: ['The list is now called Airlines and also shows the other players (👤), one card per player, even before they fly. They count as small, mid-size (from 15 aircraft) or major (from 60) and grow along.'],
      },
      {
        title: 'Better photo of the 727-200',
        items: ['The Boeing 727-200 now shows a photo of the whole aircraft instead of just the nose.'],
      },
    ],
  },
  {
    version: '1.4.5',
    date: '2026-12-16',
    nl: [
      {
        title: 'Concurrent op je basis: uit is echt uit',
        items: [
          'Met "Concurrent op je basis" uit heb je geen thuisconcurrent meer, en staat dat label ook nergens.',
          'Een echte maatschappij wordt niet meer naar een ander vliegveld verplaatst (zoals Delta naar Chicago als je in Atlanta begint). Hij doet dan niet mee, en er komt een andere echte maatschappij uit je land of werelddeel voor in de plaats, op zijn eigen thuisbasis.',
          'Nieuwe maatschappijen die later in het spel opgericht worden, beginnen met deze instelling uit ook niet op je basis.',
          'Staat de instelling aan, dan is je thuisconcurrent de maatschappij op je eigen basis.',
        ],
      },
    ],
    en: [
      {
        title: 'Rival on your base: off really means off',
        items: [
          'With "Rival on your base" off you no longer have a home rival, and that label is gone too.',
          'A real airline is no longer moved to another airport (like Delta to Chicago when you start in Atlanta). It sits this game out, and another real airline from your country or continent takes its place, at its own home base.',
          'New airlines founded later in the game do not start on your base either with this setting off.',
          'With the setting on, your home rival is the airline on your own base.',
        ],
      },
    ],
  },
  {
    version: '1.4.4',
    date: '2026-12-16',
    nl: [
      {
        title: 'Zakgeld naar grootte van je basis',
        items: [
          'Hoe kleiner de markt rond je thuisbasis, hoe meer zakgeld je krijgt bovenop je eerste 737. In 1970 op moeilijkheid 5: Atlanta en Amsterdam €0,25 mln, Bangkok €0,35 mln, Nairobi €1,1 mln, Dar es Salaam €2,3 mln en Cochabamba €4 mln.',
          'Het startscherm laat het bedrag zien zodra je een basis kiest. Online geldt het per speler, voor zijn eigen basis.',
        ],
      },
      {
        title: 'Concurrent op je basis',
        items: [
          'Nieuwe instelling bij een nieuw spel of een nieuwe wereld: "Concurrent op je basis". Aan (standaard): elke speler krijgt een computermaatschappij op zijn eigen basis, ook wie later in een online wereld instapt. Uit: er wordt niemand op je basis gezet.',
          'Een maatschappij die al op een vliegveld zat, blijft daar gewoon. Bij meedoen met een wereld zie je na het kiezen van je basis meteen wie daar al zit (computermaatschappijen en 👤 spelers), of dat er een concurrent bij komt.',
        ],
      },
      {
        title: 'Marktonderzoeker',
        items: [
          'Iedereen ziet nu op elke route een ruwe schatting van de vraag (±40%), ook zonder marktonderzoeker. Ook "Markt vandaag" bij je routes is nu een schatting in plaats van het exacte aantal.',
          'Een marktonderzoeker maakt de schatting meteen op álle routes nauwkeuriger, zonder losse onderzoeken en zonder wachten: niveau 1 ±20% met een tip hoeveel vluchten je vol krijgt, niveau 2 ±10% per klasse en wat je concurrenten ongeveer vervoeren, niveau 3 ±3%.',
        ],
      },
    ],
    en: [
      {
        title: 'Pocket money by base size',
        items: [
          'The smaller the market around your home base, the more pocket money you get on top of your first 737. In 1970 at difficulty 5: Atlanta and Amsterdam €0.25M, Bangkok €0.35M, Nairobi €1.1M, Dar es Salaam €2.3M and Cochabamba €4M.',
          'The start screen shows the amount as soon as you pick a base. Online it applies per player, for their own base.',
        ],
      },
      {
        title: 'Rival on your base',
        items: [
          'New setting for a new game or world: "Rival on your base". On (default): every player gets a computer airline on their own base, also players who join an online world later. Off: nobody is put on your base.',
          'An airline that was already at an airport stays there. When joining a world you see right after picking your base who is already there (computer airlines and 👤 players), or that a rival will start there.',
        ],
      },
      {
        title: 'Market researcher',
        items: [
          'Everyone now sees a rough demand estimate on every route (±40%), also without a market researcher. "Market today" on your routes is now an estimate too instead of the exact number.',
          'A market researcher makes the estimate more accurate on all routes at once, without separate studies or waiting: level 1 ±20% with a tip on how many flights you can fill, level 2 ±10% per class and roughly what your rivals carry, level 3 ±3%.',
        ],
      },
    ],
  },
  {
    version: '1.4.3',
    date: '2026-12-16',
    nl: [
      {
        title: 'Nieuwe levertijden',
        items: [
          'Narrow-body toestellen: het eerste toestel van een bestelling komt na 3 weken, daarna elke 2 weken één.',
          'Widebody toestellen (zoals 747, 767, 777, A330, DC-10): het eerste toestel komt na 4 weken, daarna elke 3 weken één.',
          'Een tweede, losse bestelling van dezelfde typefamilie sluit achter in de rij: de fabriek begint pas als je eerdere bestelling klaar is, en dan geldt weer de volle aanlooptijd. Eén grote bestelling is dus sneller dan een paar losse.',
          'Bij het kopen zie je nu of een type narrow-body of widebody is, wanneer het eerste en laatste toestel komt, en tot wanneer de productielijn nog bezet is.',
        ],
      },
      {
        title: 'Rustiger begin',
        items: [
          'Je startkapitaal is nu precies genoeg voor één nieuwe Boeing 737 van je startjaar (de nieuwste die er dan is) met startkorting, plus een klein zakcentje voor de eerste dagen. Daarna moet je het verdienen met dat ene toestel. In 1970 is dat een 737-200 en begin je met €20,7 mln.',
          'Leasen kan alleen als je de eerste 6 maanden direct contant betaalt (voor een 737-200 in 1970 ongeveer €1,4 mln). Die 6 maanden krijg je daarna geen leaserekening.',
          'Wie later in een online wereld instapt, krijgt geld voor de nieuwste 737 van dat moment.',
        ],
      },
      {
        title: 'Realistischer onweer',
        items: [
          'Buien op koufronten en daarachter zijn niet meer allemaal onweersbuien. Of een bui onweer wordt, hangt nu af van plek en seizoen, zoals op echte bliksemkaarten.',
          'Boven open oceaan geeft een winterfront vooral regen en maar af en toe onweer. Het staartje van een front in de subtropen (zoals bij de Canarische Eilanden en de Bahama\'s) wordt zwakker en geeft bijna geen onweer meer.',
          'Warme zeeën houden hun winteronweer: de Golfstroom, de Golf van Mexico, de Kuroshio bij Japan, de zeeën bij Zuid-Afrika en Oost-Australië, en de Middellandse Zee (die in herfst en winter juist het meeste onweer heeft).',
          'Zomeronweer boven land (VS, Europa, China, Argentinië) blijft zoals het was. Gewone regen blijft op de kaart en daar vliegen toestellen gewoon doorheen.',
        ],
      },
    ],
    en: [
      {
        title: 'New delivery times',
        items: [
          'Narrow-body aircraft: the first plane of an order arrives after 3 weeks, then one every 2 weeks.',
          'Wide-body aircraft (such as 747, 767, 777, A330, DC-10): the first plane arrives after 4 weeks, then one every 3 weeks.',
          'A second, separate order of the same type family joins the back of the queue: the factory starts only once your earlier order is done, and the full lead time applies again. One big order is faster than several small ones.',
          'When buying you now see whether a type is narrow-body or wide-body, when the first and last plane arrive, and until when the production line is busy.',
        ],
      },
      {
        title: 'Slower start',
        items: [
          'Your starting capital is now just enough for one new Boeing 737 of your start year (the newest one on sale) with the starter discount, plus a little pocket money for the first days. After that you earn it with that one plane. In 1970 that is a 737-200 and you start with €20.7M.',
          'Leasing needs the first 6 months paid in cash up front (about €1.4M for a 737-200 in 1970). You get no lease bill for those 6 months.',
          'Players who join an online world later get money for the newest 737 of that moment.',
        ],
      },
      {
        title: 'More realistic thunderstorms',
        items: [
          'Showers on and behind cold fronts are no longer all thunderstorms. Whether a shower becomes a storm now depends on place and season, as on real lightning maps.',
          'Over the open ocean a winter front mostly brings rain and only now and then a storm. The trailing end of a front in the subtropics (such as near the Canary Islands and the Bahamas) weakens and rarely gives thunder.',
          'Warm seas keep their winter thunder: the Gulf Stream, the Gulf of Mexico, the Kuroshio near Japan, the seas off South Africa and eastern Australia, and the Mediterranean (whose stormiest season is autumn and winter).',
          'Summer thunder over land (US, Europe, China, Argentina) stays as it was. Ordinary rain stays on the map and planes simply fly through it.',
        ],
      },
    ],
  },
  {
    version: '1.4.2',
    date: '2026-12-16',
    nl: [
      {
        title: 'Geen namen van echte maatschappijen',
        items: [
          'Staan echte luchtvaartmaatschappijen aan, dan kun je je eigen maatschappij (en je dochtermaatschappij) geen naam meer geven van een echte maatschappij, zoals KLM, Lufthansa of Ryanair. Zo staat dezelfde naam nooit twee keer in het spel.',
          'Dat geldt voor alle echte maatschappijen uit het spel, ook voor maatschappijen die al gestopt zijn (zoals Pan Am) en voor maatschappijen die pas later worden opgericht (zoals easyJet in een spel dat in 1970 begint).',
          'Hoofdletters, spaties, accenten en woorden als "Airlines" maken niet uit: "Lufthansa Airlines", "K.L.M." en "Easy Jet" worden ook herkend.',
          'Dit wordt ook online op de server gecontroleerd, bij het maken van en meedoen aan een wereld.',
        ],
      },
      {
        title: 'Kopen: filter op fabrikant',
        items: [
          'Bij Vliegtuigen kopen kun je nu filteren op fabrikant, bijvoorbeeld alleen Boeing of alleen Airbus. Achter elke fabrikant zie je hoeveel types er op dat moment te koop zijn. Werkt ook bij tweedehands toestellen.',
        ],
      },
    ],
    en: [
      {
        title: 'No real airline names',
        items: [
          'With real airlines switched on, your own airline (and your subsidiary) can no longer take the name of a real airline such as KLM, Lufthansa or Ryanair, so the same name never shows up twice.',
          'This covers every real airline in the game, also those that already stopped (like Pan Am) and those that are only founded later (like easyJet in a game that starts in 1970).',
          'Capitals, spaces, accents and words like "Airlines" do not matter: "Lufthansa Airlines", "K.L.M." and "Easy Jet" are caught too.',
          'Online worlds check this on the server as well, when you create or join a world.',
        ],
      },
      {
        title: 'Buying: filter by manufacturer',
        items: [
          'When buying aircraft you can now filter by manufacturer, for example only Boeing or only Airbus. Each manufacturer shows how many types are on sale right now. Also works for used aircraft.',
        ],
      },
    ],
  },
  {
    version: '1.4.1',
    date: '2026-12-16',
    nl: [
      {
        title: 'Online wereldlijst',
        items: [
          'In het startmenu en bij Online met vrienden zie je per wereld nu je airlinenaam, welke datum en welk jaar het daar is, en hoeveel geld je hebt.',
          'Echte spelers staan nu ook in de ranglijsten met 👤 en hun gebruikersnaam, en elke speler staat er één keer in (ook met meerdere bases). Ook bij allianties en codeshares zie je 👤.',
        ],
      },
    ],
    en: [
      {
        title: 'Online world list',
        items: [
          'The start menu and the online screen now show, for each world, your airline name, the date and year in that world, and how much money you have.',
          'Real players now also show in the rankings with 👤 and their user name, once per player (also with several bases). Alliances and codeshares show the 👤 too.',
        ],
      },
    ],
  },
  {
    version: '1.4',
    date: '2026-12-15',
    nl: [
      {
        title: 'Echte concurrentie',
        items: [
          'Elke route heeft per dag een vast aantal reizigers. Jij, andere spelers en computermaatschappijen verdelen die op prijs, aantal vluchten, service en reputatie.',
          'Niemand vervoert meer dan zijn stoelen: wie vol zit, stuurt de rest door naar de volgende maatschappij met plek. Is een ander goedkoper of beter, dan houd jij minder reizigers over en vullen alleen overstappers je toestel nog op.',
          'In de routekaart zie je de markt van vandaag en hoeveel reizigers jij en elke concurrent vervoeren. Onder Concurrentie staat per route welk deel van de reizigers jij hebt.',
        ],
      },
      {
        title: 'Samen op één vliegveld (online)',
        items: [
          'Echte spelers herken je aan 👤 en hun gebruikersnaam, en op de kaart krijgt elke speler een eigen kleur.',
          'Een extra baan, een langere baan en de winterdienst zijn van het vliegveld: wie als eerste bouwt, betaalt en is eigenaar, en iedereen op dat veld profiteert.',
          'Andere spelers betalen de eigenaar per vertrek voor een extra baan, en op sneeuwdagen voor de winterdienst. Er kan per vliegveld maar één winterdienst zijn.',
        ],
      },
    ],
    en: [
      {
        title: 'Real competition',
        items: [
          'Every route has a fixed number of travellers a day. You, other players and computer airlines share them by fare, frequency, service and reputation.',
          'Nobody carries more than its seats: a full airline sends the rest on to the next one with room. If someone is cheaper or better, you keep fewer travellers and only transfer passengers still fill your planes.',
          "The route card shows today's market and how many travellers you and each competitor carry. The Competition tab shows your share per route.",
        ],
      },
      {
        title: 'Sharing an airport (online)',
        items: [
          'Real players show a 👤 and their user name, and each player has their own colour on the map.',
          'An extra runway, a longer runway and the winter service belong to the airport: whoever builds first pays and owns it, and everyone there profits.',
          'Other players pay the owner per departure for an extra runway, and on snow days for the winter service. There can be only one winter service per airport.',
        ],
      },
    ],
  },
  {
    version: '1.3',
    date: '2026-12-15',
    nl: [
      {
        title: 'Weer: gevarieerder en realistischer',
        items: [
          'Lagedrukgebieden ontstaan nu op de plekken waar dat in het echt gebeurt (ongeveer 19 gebieden, zoals bij IJsland, de Golf van Genua en Japan) en volgen echte stormbanen. Elk lagedrukgebied is anders van vorm en grootte.',
          'Fronten hebben een levensloop: eerst een breed warmtefront met gewone regen en een smal koufront met buien, later een occlusie die om de kern heen krult. Achter het koufront vallen losse buien.',
          'Losse buien: onweer boven land in de middag (op lokale tijd), nachtelijke onweerscomplexen, de moesson en blokkades waarbij het weer dagenlang hetzelfde blijft.',
          'Vliegtuigen vliegen alleen nog om echte onweerswolken heen. Gewone regen vliegen ze door en dat geeft alleen wat vertraging bij de nadering als het boven het vliegveld regent. Het weer is beter verspreid: vaker een bui, minder grote omwegen.',
          'Op de kaart: onweer met een rode kern en bliksemflitsen, gewone regen zacht blauw en groen.',
        ],
      },
      {
        title: 'Sneeuw en winterdienst',
        items: [
          'Sneeuw valt waar en wanneer het koud genoeg is, inclusief meersneeuw bij de Grote Meren en Japan en poollagen. Op de kaart is sneeuw lichtblauw tot wit.',
          'Sneeuw zorgt voor vertraging en geannuleerde vluchten. Een ❄ op de kaart, een regel in de routekaart en een nieuwsbericht laten zien waar het je raakt.',
          'Nieuw bij elke basis: een eigen winterdienst (ontijzelen en sneeuwruimen). Je eigen vluchten hebben 70% minder last van sneeuw en ijzel, en andere maatschappijen betalen je op sneeuwdagen voor het gebruik.',
        ],
      },
      {
        title: 'Vracht en prijzen',
        items: [
          'Bijzondere vracht: grote vrachtvliegtuigen vanaf 50 ton vervoeren medicijnen, dieren, gevaarlijke stoffen en waardevolle zendingen voor ongeveer het dubbele tarief. Extra grote stukken passen alleen in de grootste (vanaf 90 ton, zoals 747F en 777F). Grote vrachtvliegtuigen op lange routes zijn nu winstgevend.',
          'De prijsagent mikt op precies volle vliegtuigen en verhoogt prijzen minder ver (tot 1,2 tot 1,4 keer het normale tarief).',
        ],
      },
    ],
    en: [
      {
        title: 'Weather: more varied and realistic',
        items: [
          'Lows now form where they do in reality (about 19 regions, such as near Iceland, the Gulf of Genoa and Japan) and follow real storm tracks. Every low has its own shape and size.',
          'Fronts have a life cycle: first a wide warm front with steady rain and a narrow cold front with showers, later an occlusion that curls round the centre. Loose showers follow behind the cold front.',
          'Loose showers: afternoon thunderstorms over land (by local time), night-time storm complexes, the monsoon, and blocking patterns that keep the weather the same for days.',
          'Planes only fly round real thunderstorms. They fly through ordinary rain, which only slows the approach when it rains at the airport. The weather is spread more evenly: more flights see a shower, fewer take big detours.',
          'On the map: thunderstorms with a red heart and lightning flashes, ordinary rain in soft blue and green.',
        ],
      },
      {
        title: 'Snow and winter service',
        items: [
          'Snow falls where and when it is cold enough, including lake-effect snow near the Great Lakes and Japan and polar lows. On the map snow shows pale blue to white.',
          'Snow causes delays and cancellations. A ❄ on the map, a line in the route card and a news item show where it hits you.',
          'New at every base: your own winter service (de-icing and snow clearing). Your own flights suffer 70% less from snow and ice, and other airlines pay you to use it on snow days.',
        ],
      },
      {
        title: 'Cargo and fares',
        items: [
          'Special cargo: big freighters from 50 t carry pharma, live animals, dangerous goods and valuables for about twice the rate. Outsize pieces only fit the biggest (from 90 t, such as the 747F and 777F). Big freighters on long routes now make money.',
          'The price agent aims for exactly full planes and raises fares less far (up to 1.2 to 1.4 times the normal fare).',
        ],
      },
    ],
  },
  {
    version: '1.2',
    date: '2026-12-15',
    nl: [
      {
        title: 'Grote investeringen',
        items: [
          'Eigen onderhoudsbasis (vanaf 100 toestellen): goedkoper onderhoud en kortere checks voor toestellen van die basis. Je verdient ook iets aan onderhoud voor anderen.',
          'Opleidingscentrum (vanaf 80 toestellen): minder personeelskosten, minder vertraging en een betere reputatie.',
          'Eigen catering per basis (vanaf 60 toestellen): maaltijden zijn iets goedkoper en beter. Het chefmenu met wijn en het meergangenmenu kun je alleen nog serveren met eigen catering.',
          'Brandstofbesparende aanpassingen (vanaf 50 toestellen): winglets, motorupgrades en lichtere stoelen, elk vanaf het jaar dat ze echt bestonden. Kies per type hoeveel toestellen tegelijk de hangar in gaan. Reservetoestellen gaan eerst.',
        ],
      },
      {
        title: 'Dochtermaatschappij',
        items: [
          'Nieuw tabblad Dochter: richt vanaf 150 toestellen en 10 jaar een tweede merk op met eigen naam, kleur, reputatie en sterren (€1 miljard, 6 maanden).',
          'Kies budget (meer economy, minder business) of regionaal (sterk op routes tot 1.500 km). Vluchten van de dochter zijn 15% goedkoper aan bemanning, onderhoud, landen en gates.',
          'Draag routes over (de toestellen gaan mee) of koop toestellen en open routes direct voor de dochter. Overstappers wisselen gewoon tussen beide merken op je hubs.',
          'De dochter mag nooit groter worden dan de hoofdmaatschappij, gemeten op omzet over de laatste 12 maanden.',
        ],
      },
      {
        title: 'Leases en vlootvernieuwing',
        items: [
          'Een lease loopt nu 10 jaar. Je krijgt 90 en 30 dagen vooraf een bericht. Doe je niets, dan gaat het toestel terug naar de leasemaatschappij.',
          'Koop een geleaset toestel over voor wat een tweedehands toestel van die leeftijd kost, of verleng de lease 3 jaar tegen een lager tarief. Automatisch verlengen kan met een vinkje bij Vloot.',
          'Bestaande leases lopen nog minstens een jaar door.',
          'Oude toestellen vervangen: kies bij Vloot oude toestellen en een nieuw type. Elk nieuw toestel neemt bij levering de routes over, het oude vertrekt.',
        ],
      },
      {
        title: 'Overig',
        items: [
          'Bij Kopen filter je op minimaal bereik, maximale baanlengte en of het toestel op je basis past.',
          'Klik naast een route op de kaart om hem niet meer te selecteren.',
        ],
      },
    ],
    en: [
      {
        title: 'Big investments',
        items: [
          'Own maintenance base (from 100 aircraft): cheaper maintenance and shorter checks for aircraft at that base. You also earn a little from third-party work.',
          'Training centre (from 80 aircraft): lower staff costs, fewer delays and a better reputation.',
          'Own catering per base (from 60 aircraft): meals are a bit cheaper and better. The chef menu with wine and the multi-course menu now need your own catering.',
          'Fuel-saving retrofits (from 50 aircraft): winglets, engine upgrades and lighter seats, each from the year they really existed. Choose per type how many aircraft go into the hangar at once. Spare aircraft go first.',
        ],
      },
      {
        title: 'Subsidiary',
        items: [
          'New Subsidiary tab: from 150 aircraft and 10 years, found a second brand with its own name, colour, reputation and stars (€1 billion, 6 months).',
          'Choose budget (more economy, less business) or regional (strong on routes up to 1,500 km). Subsidiary flights cost 15% less in crew, maintenance, landing and gates.',
          'Move routes (their aircraft go along) or buy aircraft and open routes straight for the subsidiary. Transfer passengers change between both brands at your hubs.',
          'The subsidiary may never grow bigger than the parent, measured on revenue over the last 12 months.',
        ],
      },
      {
        title: 'Leases and fleet renewal',
        items: [
          'A lease now runs 10 years. You get a message 90 and 30 days before it ends. If you do nothing, the aircraft goes back to the lessor.',
          'Buy a leased aircraft for what a used one of that age costs, or extend the lease by 3 years at a lower rate. Automatic extension is a checkbox in Fleet.',
          'Existing leases run for at least another year.',
          'Replace old aircraft: pick old aircraft and a new type in Fleet. Each new aircraft takes over the routes on delivery and the old one leaves.',
        ],
      },
      {
        title: 'Other',
        items: [
          'In Buy you can filter on minimum range, maximum runway length and whether the aircraft fits your base.',
          'Click next to a route on the map to deselect it.',
        ],
      },
    ],
  },
  {
    version: '1.1',
    date: '2026-12-15',
    nl: [
      {
        title: 'Overstappen',
        items: [
          'Kies per hub een minimale overstaptijd van 45, 60 of 90 minuten. Korter trekt meer overstappers en levert een hogere prijs op, maar meer mensen missen hun aansluiting.',
          'Een gemiste aansluiting kost geld: omboeken met een voucher, een hotelnacht als de laatste vlucht van de dag weg is, of een ticket bij een andere maatschappij als de route niet dagelijks vliegt. Dit geldt alleen voor overstappers.',
          'Vanaf 17 februari 2005 betaal je in Europa compensatie volgens de EU-regels (€250, €400 of €600), minder als het weer de schuld is.',
          'De routekaart laat zien hoeveel overstappers hun aansluiting misten en wat er met ze gebeurde. Bij Financiën staat een eigen regel voor deze kosten.',
        ],
      },
      {
        title: 'Reservetoestellen',
        items: [
          'Een reservetoestel neemt alleen nog vluchten over die het echt kan vliegen (bereik en baanlengte). Een 737 neemt dus geen 777-vlucht naar San Francisco over.',
          'Een kleiner reservetoestel neemt minder passagiers mee. Bij Vloot zie je per reserve hoeveel toestellen hij kan vervangen.',
        ],
      },
      {
        title: 'Balans',
        items: [
          'De vraag volgt beter het echte aantal passagiers per vliegveld. Opkomende markten in Azië, Zuid-Amerika en Afrika groeien mee met de jaren.',
          'Landen waar veel binnenlands wordt gevlogen, zoals Indonesië, de Filipijnen, Brazilië en India, hebben meer binnenlandse vraag.',
          'Ongeveer 60 opkomende vliegvelden toegevoegd met echte passagiersaantallen, zoals Surabaya, Bangkok Don Mueang, São Paulo Congonhas en Dar es Salaam.',
          'Prijzen verschillen per regio, en ver boven de richtprijs haken passagiers sneller af.',
          'Kleinere vliegvelden zijn moeilijker, maar een maatschappij beginnen is overal mogelijk.',
        ],
      },
      {
        title: 'Kaart',
        items: [
          'Klik op een vliegtuigje om zijn route en de baan van vandaag te zien.',
          'Vliegtuigen wijken alleen uit voor zware buien en maken geen grote omwegen of lussen meer.',
          'In de donkere modus zijn landsgrenzen beter zichtbaar, ook in de nacht.',
          "De nachtweergave is veel sneller, ook met een grote vloot.",
        ],
      },
    ],
    en: [
      {
        title: 'Transfers',
        items: [
          'Choose a minimum connection time of 45, 60 or 90 minutes per hub. Shorter attracts more transfer passengers and a higher fare, but more of them miss their connection.',
          'A missed connection costs money: rebooking with a voucher, a hotel night when the last flight of the day is gone, or a ticket on another airline when the route is not daily. This applies only to transfer passengers.',
          'From 17 February 2005 you pay EU compensation in Europe (€250, €400 or €600), less when the weather is to blame.',
          'The route card shows how many transfer passengers missed their connection and what happened to them. Finance has its own line for these costs.',
        ],
      },
      {
        title: 'Spare aircraft',
        items: [
          'A spare aircraft only takes over flights it can actually fly (range and runway). A 737 will not take over a 777 flight to San Francisco.',
          'A smaller spare carries fewer passengers. The Fleet tab shows how many aircraft each spare can replace.',
        ],
      },
      {
        title: 'Balance',
        items: [
          'Demand follows the real passenger numbers per airport more closely. Emerging markets in Asia, South America and Africa grow over the years.',
          'Countries with a lot of domestic flying, such as Indonesia, the Philippines, Brazil and India, have more domestic demand.',
          'About 60 emerging airports added with real passenger numbers, such as Surabaya, Bangkok Don Mueang, São Paulo Congonhas and Dar es Salaam.',
          'Fares differ per region, and passengers drop off faster when you price far above the reference fare.',
          'Smaller airports are harder, but starting an airline is possible everywhere.',
        ],
      },
      {
        title: 'Map',
        items: [
          'Click a plane to see its route and today\'s track.',
          'Planes only avoid heavy showers and no longer make big detours or loops.',
          'Country borders are easier to see in dark mode, also at night.',
          'The night view is much faster, also with a big fleet.',
        ],
      },
    ],
  },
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
