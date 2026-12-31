import { catalogLanguage } from "./locale.mjs";

/** English source labels are stable presentation keys only. The catalog never
 * receives entity IDs, YAML values, user labels, or native HA selector tokens.
 * Schema coverage tests enumerate all registered card/variant definitions. */
export const editorCs = {
  "12 hours": "12 hodin",
  "24 hours": "24 hodin",
  "48 hours": "48 hodin",
  "6 hours": "6 hodin",
  Accent: "Zvýrazněná",
  Action: "Akce",
  Actions: "Akce",
  "Actions card": "Karta akcí",
  "Actions fallback": "Náhradní akce",
  "Active map": "Aktivní mapa",
  Advanced: "Pokročilé",
  "Advanced display options": "Pokročilé možnosti zobrazení",
  "Advanced history options": "Pokročilé možnosti historie",
  "Advanced interaction options": "Pokročilé možnosti ovládání",
  "Advanced layout": "Pokročilé rozložení",
  "Advanced lightning sources": "Pokročilé zdroje údajů o blescích",
  "Advanced observations and pollutants":
    "Pokročilé údaje o měření a znečištění",
  "Advanced sources": "Pokročilé zdroje",
  "Advanced sources and reading overrides":
    "Pokročilé zdroje a vlastní přiřazení měření",
  "Advanced station assignments": "Pokročilé přiřazení stanice",
  "Advanced: detection sources": "Pokročilé: zdroje detekce",
  "Advanced: explicit controls and safety":
    "Pokročilé: výslovné ovládání a bezpečnost",
  "Advanced: health sensors": "Pokročilé: senzory provozního stavu",
  "Advanced: motion sensors": "Pokročilé: pohybové senzory",
  "Advanced: obstruction sensor (required to close a cover)":
    "Pokročilé: senzor překážky (nutný pro zavření vrat)",
  "Advanced: paired lock (optional)": "Pokročilé: přiřazený zámek (volitelné)",
  Alarm: "Alarm",
  "Alarm device": "Zařízení alarmu",
  "Alarm entity / explicit control target":
    "Entita alarmu / výslovný cíl ovládání",
  "Align status with title baseline": "Zarovnat stav s účařím nadpisu",
  All: "Vše",
  "Ambient motion": "Pohyb v okolí",
  "Apparent temperature": "Pocitová teplota",
  Appearance: "Vzhled",
  "Appliance device (or choose a status entity)":
    "Zařízení spotřebiče (nebo zvolte stavovou entitu)",
  "Appliance type": "Typ spotřebiče",
  "Area cleaned": "Uklizená plocha",
  "Author attribute": "Atribut autora",
  "Auto (allocated width)": "Automaticky (podle dostupné šířky)",
  Automatic: "Automaticky",
  "Automatic camera selection": "Automatický výběr kamery",
  Battery: "Baterie",
  "Binary entities": "Binární entity",
  "Binary status": "Binární stav",
  "Binary: off label": "Binární stav: popisek vypnuto",
  "Binary: on label": "Binární stav: popisek zapnuto",
  "Binary: show when": "Binární stav: zobrazit když",
  "Always show": "Zobrazit vždy",
  "Only when on": "Pouze při zapnutí",
  "Only when off": "Pouze při vypnutí",
  "Only when unavailable": "Pouze při nedostupnosti",
  "Camera device": "Zařízení kamery",
  "Camera entity override (optional)": "Vlastní entita kamery (volitelné)",
  Cameras: "Kamery",
  Card: "Karta",
  "Card action": "Akce karty",
  "Center status vertically": "Svisle vycentrovat stav",
  "Cleaning solution": "Čisticí roztok",
  "Cleaning time": "Doba úklidu",
  Clock: "Hodiny",
  "Cloud base": "Základna oblačnosti",
  Color: "Barva",
  "Color binary status text": "Obarvit text binárního stavu",
  Commands: "Příkazy",
  Compact: "Kompaktní",
  "Compact maximum width (px)": "Maximální šířka kompaktního zobrazení (px)",
  "Content inset": "Odsazení obsahu",
  Danger: "Nebezpečí",
  Warning: "Varování",
  Success: "Úspěch",
  Information: "Informace",
  Neutral: "Neutrální",
  "Style native controls": "Stylovat nativní ovládání",
  "Surface tone": "Barevný tón povrchu",
  "Apply Harborline styling to native tile controls and dividers within the embedded card.":
    "Použít styl Harborline pro nativní ovládací dlaždice a oddělovače ve vložené kartě.",

  Controls: "Ovládání",
  "Current conditions source": "Zdroj aktuálních podmínek",
  "Cycle completed": "Cyklus dokončen",
  "Cycle mapping": "Přiřazení cyklu",
  "Cycle phase": "Fáze cyklu",
  "Cycle selector": "Výběr cyklu",
  Daily: "Denní",
  "Data available": "Data dostupná",
  "Default filter": "Výchozí filtr",
  "Default history hours": "Výchozí délka historie (hodiny)",
  "Dependency fallbacks": "Náhradní zobrazení závislostí",
  Details: "Podrobnosti",
  "Details path": "Cesta k podrobnostem",
  "Details type": "Typ podrobností",
  "Detection entity": "Entita detekce",
  "Detection hold time": "Doba zobrazení detekce",
  Device: "Zařízení",
  "Dew point": "Rosný bod",
  Dishwasher: "Myčka nádobí",
  "Dishwasher supplies": "Spotřební materiál myčky",
  Display: "Zobrazení",
  "Display label": "Zobrazovaný popisek",
  "Display label (optional)": "Zobrazovaný popisek (volitelné)",
  "Display name (optional)": "Zobrazované jméno (volitelné)",
  "Display options": "Možnosti zobrazení",
  "Display overrides": "Vlastní nastavení zobrazení",
  "Distance last lightning strike": "Vzdálenost posledního úderu blesku",
  Door: "Dveře",
  Doorbell: "Zvonek",
  "Doorbell ring": "Zazvonění",
  Doors: "Dveře",
  "Double tap action": "Akce při dvojitém klepnutí",
  Drawer: "Výsuvný panel",
  "Dry mop": "Vysušit mop",
  Dryer: "Sušička",
  "Dust bag": "Sáček na prach",
  "Elapsed duration": "Uplynulá doba",
  "Embedded content": "Vložený obsah",
  "Embedded game details": "Vložené podrobnosti zápasu",
  "Empty dustbin": "Vyprázdnit zásobník",
  "Enable native cleaning controls": "Povolit nativní ovládání úklidu",
  "Energy used": "Spotřebovaná energie",
  Entities: "Entity",
  Entity: "Entita",
  "Entity details": "Podrobnosti entity",
  "Entity for more info": "Entita pro podrobnosti",
  "Entity override (optional)": "Vlastní entita (volitelné)",
  "Entity override / explicit control target (optional)":
    "Vlastní entita / výslovný cíl ovládání (volitelné)",
  "Entry point groups": "Skupiny vstupů",
  "Estimated finish timestamp": "Odhadovaný čas dokončení",
  "Even Sections gutters": "Rovnoměrné mezery v sekcích",
  "Event role (when not uniquely identified)":
    "Role události (pokud není jednoznačná)",
  "Event type": "Typ události",
  "Event type labels": "Popisky typů událostí",
  Eyebrow: "Malý nadpis",
  Fallbacks: "Náhradní zobrazení",
  "Filled pill": "Vyplněné tlačítko",
  "Filter life": "Životnost filtru",
  "Forecast source": "Zdroj předpovědi",
  "Full bleed": "Až k okraji",
  "Full presentation at wider card widths":
    "Plné zobrazení při větší šířce karty",
  "Full scoreboard": "Plná výsledková tabule",
  Garage: "Garáž",
  Greeting: "Pozdrav",
  Groups: "Skupiny",
  "Hold action": "Akce při podržení",
  "Home Assistant Assist": "Home Assistant Assist",
  Hourly: "Hodinová",
  Humidity: "Vlhkost",
  Icon: "Ikona",
  "Icon override": "Vlastní ikona",
  "Icon tap action": "Akce při klepnutí na ikonu",
  Id: "ID",
  Illuminance: "Osvětlenost",
  "Inline link": "Odkaz v řádku",
  "Inline status": "Stav v řádku",
  "Internal dashboard path": "Interní cesta k nástěnce",
  "Internal navigation": "Interní navigace",
  "Is freezing": "Mrzne",
  "Is lightning": "Blýská se",
  "Is raining": "Prší",
  Label: "Popisek",
  Layout: "Rozložení",
  "Legacy details entity (optional)": "Původní entita podrobností (volitelné)",
  "Legacy station anchor (optional)":
    "Původní referenční entita stanice (volitelné)",
  "Lightning strikes last 3 hours": "Údery blesku za poslední 3 hodiny",
  "Lightning strikes last hour": "Údery blesku za poslední hodinu",
  "Local lightning sensor override": "Vlastní místní senzor blesků",
  "Local weather station (optional)":
    "Místní meteorologická stanice (volitelné)",
  Lock: "Zámek",
  Locks: "Zámky",
  "Main brush life": "Životnost hlavního kartáče",
  "Measured rain rate": "Naměřená intenzita deště",
  "Mop attachment": "Připojení mopu",
  "Mop life": "Životnost mopu",
  Motion: "Pohyb",
  "Mushroom entity card": "Karta entity Mushroom",
  Name: "Název",
  "Native Tile": "Nativní dlaždice",
  "Native button": "Nativní tlačítko",
  "Native fallback": "Nativní náhrada",
  "Needs attention": "Vyžaduje pozornost",
  "Nested card configuration": "Konfigurace vložené karty",
  None: "Žádná",
  "Normal detection": "Běžná detekce",
  "Observation timestamp sensor (optional)": "Senzor času měření (volitelné)",
  "Observations are preliminary": "Měření jsou předběžná",
  "Observed raining status": "Pozorovaný stav deště",
  "Optional cleaning telemetry": "Volitelné údaje o úklidu",
  "Optional clock and greeting": "Volitelné hodiny a pozdrav",
  "Optional cycle overrides": "Volitelná vlastní přiřazení cyklu",
  "Optional dock and maintenance telemetry":
    "Volitelné údaje o dokovací stanici a údržbě",
  "Optional drawer": "Volitelný výsuvný panel",
  "Compact media": "Kompaktní média",
  "Optional compact media": "Volitelná kompaktní média",
  "Compact viewport width (px)": "Kompaktní šířka zobrazení (px)",
  "Compact camera aspect ratio": "Kompaktní poměr stran kamery",
  "Compact radar height": "Kompaktní výška radaru",
  "Defaults to 700 pixels. Uses the viewport, not the card width.":
    "Výchozí hodnota 700 pixelů. Používá šířku zobrazení, nikoli karty.",
  "Native camera ratio, such as 4:3.":
    "Nativní poměr stran kamery, například 4:3.",
  "Native radar height, such as 264px.":
    "Nativní výška radaru, například 264px.",
  "Optional embedded content": "Volitelný vložený obsah",
  "Optional entry point groups": "Volitelné skupiny vstupů",
  "Optional inline status readings": "Volitelné stavy a hodnoty v řádku",
  "Optional nested cards": "Volitelné vložené karty",
  "Optional remote controls": "Volitelné dálkové ovládání",
  "Optional vacuum controls": "Volitelné ovládání vysavače",
  "Optional wide presentation": "Volitelné široké zobrazení",
  "Outdoor US EPA AQI sensor": "Venkovní senzor AQI podle US EPA",
  "Override station readings": "Vlastní přiřazení měření stanice",
  "Override station status": "Vlastní přiřazení stavu stanice",
  "Override team colors": "Vlastní barvy týmů",
  "Ozone concentration sensor (optional)":
    "Senzor koncentrace ozonu (volitelné)",
  "PM10 concentration sensor (optional)": "Senzor koncentrace PM10 (volitelné)",
  "PM2.5 concentration sensor (optional)":
    "Senzor koncentrace PM2,5 (volitelné)",
  Package: "Zásilka",
  Padded: "S odsazením",
  "Page size": "Velikost stránky",
  "Pause button": "Tlačítko pozastavení",
  Period: "Období",
  Pill: "Kompaktní tlačítko",
  "Pill content entity (optional)": "Entita obsahu tlačítka (volitelné)",
  "Pill display": "Zobrazení kompaktního tlačítka",
  "Pipeline id": "ID hlasové služby",
  "Pollutant concentrations are estimates":
    "Koncentrace znečišťujících látek jsou odhady",
  PowerDisk: "PowerDisk",
  "Precipitation intensity": "Intenzita srážek",
  "Precipitation rate": "Intenzita srážek",
  "Precipitation today": "Dnešní srážky",
  Presentation: "Způsob zobrazení",
  "Pressure trend": "Trend tlaku",
  Priority: "Priorita",
  "Program or course": "Program nebo režim",
  "Quote attribute": "Atribut citátu",
  "Quote entity": "Entita citátu",
  "Rain accumulated today": "Dnešní úhrn srážek",
  "Rain accumulated yesterday": "Včerejší úhrn srážek",
  "Range hours": "Časový rozsah (hodiny)",
  "Read-only": "Pouze pro čtení",
  "Related location (optional)": "Související místo (volitelné)",
  "Remaining duration": "Zbývající doba",
  "Reporting station sensor (optional)": "Senzor stanice měření (volitelné)",
  Responsive: "Responzivní",
  "Rinse aid": "Leštidlo",
  "Sea level pressure": "Tlak přepočtený na hladinu moře",
  "Sea-level pressure (not station pressure)":
    "Tlak na hladině moře (nikoli tlak stanice)",
  "Sections style": "Styl sekcí",
  "Security activity": "Bezpečnostní události",
  "Separate forecast source": "Samostatný zdroj předpovědi",
  "Separate station status device (optional)":
    "Samostatné zařízení stavu stanice (volitelné)",
  "Show alert badges": "Zobrazit výstražné odznaky",
  "Show attributes": "Zobrazit atributy",
  "Show chevron": "Zobrazit šipku",
  "Show clock": "Zobrazit hodiny",
  "Show details action": "Zobrazit akci podrobností",
  "Show forecast": "Zobrazit předpověď",
  "Show game details action": "Zobrazit akci podrobností zápasu",
  "Show heading": "Zobrazit nadpis",
  "Show local rain status": "Zobrazit místní stav deště",
  "Show metric icons": "Zobrazit ikony hodnot",
  "Show outlook": "Zobrazit výhled",
  "Show source on card (also in details)":
    "Zobrazit zdroj na kartě (i v podrobnostech)",
  "Side brush life": "Životnost bočního kartáče",
  "Sky & Sunlight": "Obloha a sluneční svit",
  Slots: "Pozice vložených karet",
  Smart: "Chytrá detekce",
  "Solar radiation": "Sluneční záření",
  "Source device": "Zdrojové zařízení",
  Sources: "Zdroje",
  Standard: "Standardní",
  "Start a new Home Assistant Sections row":
    "Začít nový řádek sekcí Home Assistant",
  "Start listening": "Začít poslouchat",
  "Start or resume button": "Tlačítko spuštění nebo pokračování",
  "Start timestamp": "Čas zahájení",
  Station: "Stanice",
  "Station advanced": "Pokročilé nastavení stanice",
  "Station reading overrides": "Vlastní přiřazení měření stanice",
  "Station status overrides": "Vlastní přiřazení stavu stanice",
  Status: "Stav",
  "Status alignment": "Zarovnání stavu",
  "Status card": "Stavová karta",
  "Status entity (or choose a device)": "Stavová entita (nebo zvolte zařízení)",
  "Status entity override (optional)": "Vlastní stavová entita (volitelné)",
  "Status fallback": "Náhradní zobrazení stavu",
  "Status items": "Stavové položky",
  Subtitle: "Podnadpis",
  "Sun entity": "Entita slunce",
  Supplies: "Spotřební materiál",
  "Tap action": "Akce při klepnutí",
  "Team Tracker sensor": "Senzor Team Tracker",
  "Team abbreviation": "Zkratka týmu",
  "Team colors": "Barvy týmů",
  Temperature: "Teplota",
  "Thermostat device": "Zařízení termostatu",
  "Thermostat entity (manual or override)":
    "Entita termostatu (ručně nebo vlastní)",
  "Thermostat zones": "Zóny termostatů",
  "Time of last lightning strike": "Čas posledního úderu blesku",
  "Time zone override": "Vlastní časové pásmo",
  Title: "Název",
  "Title (optional)": "Název (volitelné)",
  "Title override": "Vlastní název",
  "Trigger label": "Popisek spouštěče",
  "Trigger style": "Styl spouštěče",
  Type: "Typ",
  "Unavailable message": "Zpráva při nedostupnosti",
  "Unavailable text": "Text při nedostupnosti",
  "Unit care": "Údržba zařízení",
  "Use team colors": "Použít barvy týmů",
  "Uv index": "UV index",
  Vacuum: "Vysavač",
  "Vacuum controls": "Ovládání vysavače",
  "Vacuum entity (or choose a device)":
    "Entita vysavače (nebo zvolte zařízení)",
  "Vacuum entity override (optional)": "Vlastní entita vysavače (volitelné)",
  "Vacuum maintenance": "Údržba vysavače",
  "Vacuum telemetry": "Údaje vysavače",
  Value: "Hodnota",
  "Value decimal places (optional)": "Desetinná místa hodnoty (volitelné)",
  "Value: suffix or descriptor": "Hodnota: přípona nebo popis",
  Variant: "Varianta",
  Visibility: "Viditelnost",
  "Wash mop": "Umýt mop",
  Washer: "Pračka",
  "Optional water conditions": "Volitelné podmínky vody",
  "Water temperature source": "Zdroj teploty vody",
  "Circulation override (optional)": "Vlastní entita cirkulace (volitelné)",
  "Active heating override (optional)":
    "Vlastní entita aktivního ohřevu (volitelné)",
  "Water status override (optional)": "Vlastní entita stavu vody (volitelné)",
  "Heating estimate override (optional)":
    "Vlastní entita odhadu ohřevu (volitelné)",
  "Use a native water temperature sensor or a template sensor with optional circulating, heating, status and estimate attributes.":
    "Použijte senzor teploty vody nebo šablonový senzor s volitelnými atributy circulating, heating, status a estimate.",
  "Water flow": "Průtok vody",
  "Water used": "Spotřebovaná voda",
  "Alert drawer link ID": "ID odkazu na panel výstrah",
  "Optional unique lowercase ID for opening the alert drawer from a URL fragment. Leave blank unless linking from a notification.":
    "Volitelné jedinečné ID malými písmeny pro otevření panelu výstrah pomocí fragmentu URL. Pokud nepoužíváte odkaz v oznámení, ponechte prázdné.",
  "Weather alert entity": "Entita meteorologických výstrah",
  "Weather alert sensor": "Senzor meteorologických výstrah",
  "Weather outlook text sensor": "Textový senzor výhledu počasí",
  "Weather station device": "Zařízení meteorologické stanice",
  "Whole card action": "Akce celé karty",
  Wind: "Vítr",
  "Wind cardinal": "Světová strana směru větru",
  "Wind direction": "Směr větru",
  "Wind direction from": "Odkud fouká vítr",
  "Wind gust": "Náraz větru",
  "Wind lull": "Minimální rychlost větru",
  "Wind speed": "Rychlost větru",
  Window: "Okno",
  Windows: "Okna",
  "Device assignments": "Přiřazení zařízení",
  " (override)": " (vlastní přiřazení)",
  " (from device)": " (ze zařízení)",
  "Multiple matches: ": "Více shod: ",
  ". Select an explicit entity in the editor to choose.":
    ". Vyberte v editoru konkrétní entitu.",
  "Device assignments are waiting for Home Assistant’s registry.":
    "Přiřazení zařízení čeká na registr Home Assistant.",
  "No compatible available entities on this device. You can choose an explicit entity.":
    "Na tomto zařízení nejsou dostupné kompatibilní entity. Můžete vybrat konkrétní entitu.",
  "Remote controls need verified bindings on the selected device.":
    "Dálkové ovládání vyžaduje ověřená přiřazení na vybraném zařízení.",
  ": Controls unavailable for this device":
    ": Ovládání tohoto zařízení není dostupné",
  Source: "Zdroj",
  ": select a compatible event role or entity override.":
    ": vyberte kompatibilní roli události nebo vlastní entitu.",
  Camera: "Kamera",
  Zone: "Zóna",
  "Motion sensor": "Pohybový senzor",
  "Doorbell event": "Událost zvonku",
  "Motion event": "Událost pohybu",
  "Smart detection": "Chytrá detekce",
  "Alarm panel": "Panel alarmu",
  "Vacuum entity": "Entita vysavače",
  Phase: "Fáze",
  Program: "Program",
  Started: "Zahájeno",
  "Estimated finish": "Odhadované dokončení",
  Remaining: "Zbývá",
  Elapsed: "Uplynulo",
  "Precipitation yesterday": "Včerejší srážky",
  Voltage: "Napětí",
  "A compatible ozone concentration in ppm, ppb or µg/m³.":
    "Kompatibilní koncentrace ozonu v ppm, ppb nebo µg/m³.",
  "Allocated card width (px) at which to use the compact presentation. Defaults to 280; only used in responsive/auto mode.":
    "Dostupná šířka karty (px), pod níž se použije kompaktní zobrazení. Výchozí hodnota je 280; používá se pouze v responzivním či automatickém režimu.",
  "An explicit entity takes precedence over a previously configured legacy details entity.":
    "Výslovně vybraná entita má přednost před dříve nastavenou původní entitou podrobností.",
  "Automatically prefer doorbell rings, then detections, then motion. Manual selection holds until Resume automatic.":
    "Automaticky upřednostní zazvonění, potom detekce a nakonec pohyb. Ruční výběr zůstává aktivní až do obnovení automatiky.",
  "Battery sensor in percent; no cycle progress inferred.":
    "Senzor baterie v procentech; průběh cyklu se z něj neodhaduje.",
  "Choose a Miele dishwasher for automatic discovery. For another integration, use explicit compatible sensor mappings.":
    "Pro automatické rozpoznání vyberte myčku Miele. U jiné integrace výslovně přiřaďte kompatibilní senzory.",
  "Choose a sensor that provides NWS-style alerts, or select a station for local lightning alerts. No current warnings is normal.":
    "Vyberte senzor s výstrahami ve formátu NWS, nebo stanici pro místní výstrahy na blesky. Pokud žádná výstraha neplatí, je to normální.",
  "Choose a status sensor. Explicit phase and timing mappings may be necessary for a non-Miele integration.":
    "Vyberte stavový senzor. U integrace jiné než Miele může být nutné výslovně přiřadit fáze a údaje o čase.",
  "Choose one compatible device for automatic discovery; only unique, compatible readings are used. Explicit mappings take priority.":
    "Vyberte jedno kompatibilní zařízení pro automatické rozpoznání; využijí se pouze jednoznačné kompatibilní hodnoty. Výslovná přiřazení mají přednost.",
  "Choose one compatible device or explicit entity per source. A unique source role is inferred; choose a role or entity override when ambiguous. Optional display label and related location group events from the same physical point. The timeline only reads Recorder history.":
    "Pro každý zdroj vyberte jedno kompatibilní zařízení nebo konkrétní entitu. Jednoznačná role se rozpozná automaticky; při nejednoznačnosti zvolte roli nebo vlastní entitu. Volitelný popisek a související místo seskupí události ze stejného fyzického místa. Časová osa pouze čte historii Recorderu.",
  "Choose one device per feed. A unique stream is assigned automatically; choose an entity directly for multiple streams or when no device exists. Optional, unambiguous motion and known event detections are discovered from registry metadata. Explicit detection mappings override discovery.":
    "Pro každý přenos vyberte jedno zařízení. Jediný stream se přiřadí automaticky; při více streamech nebo pokud zařízení neexistuje, vyberte entitu přímo. Volitelné jednoznačné detekce pohybu a známých událostí se rozpoznají z registru. Výslovná přiřazení detekcí mají přednost.",
  "Choose one device per monitored entry. For unusual integrations, select the compatible entity directly instead. If multiple entities match, select an override. Selecting only a device monitors status; closing a cover requires an explicit obstruction sensor and a known clear state. Missing configured health sensors block applicable commands.":
    "Pro každý sledovaný vstup vyberte jedno zařízení. U neobvyklé integrace vyberte přímo kompatibilní entitu. Při více shodách vyberte vlastní entitu. Pouhý výběr zařízení slouží ke sledování stavu; zavření vrat vyžaduje výslovný senzor překážky a známý stav bez překážky. Nedostupné nastavené provozní senzory blokují příslušné příkazy.",
  "Choose one station for compatible readings; expand Advanced station assignments for manual sources or ambiguous roles. History uses Home Assistant Recorder.":
    "Pro kompatibilní měření vyberte jednu stanici; pro ruční zdroje či nejednoznačné role rozbalte pokročilé přiřazení stanice. Historie využívá Recorder Home Assistant.",
  "Choose the appliance cycle aggregate sensor if you are not using a device. Additional mappings are optional.":
    "Pokud nevyužíváte zařízení, zvolte souhrnný senzor cyklu spotřebiče. Další přiřazení jsou volitelná.",
  "Choose the physical alarm device for status. If there is no device, select the alarm entity under Advanced. Commands require an explicitly bound entity; existing native PIN and availability checks still apply.":
    "Pro stav vyberte fyzické zařízení alarmu. Pokud zařízení neexistuje, vyberte entitu alarmu v pokročilém nastavení. Příkazy vyžadují výslovně přiřazenou entitu; stále platí nativní kontroly PINu a dostupnosti.",
  "Choose the vacuum entity if you are not using a device.":
    "Pokud nevyužíváte zařízení, zvolte entitu vysavače.",
  "Current cleaned area, not total lifetime area. Uses Home Assistant’s unit system when available.":
    "Aktuální uklizená plocha, nikoli celková plocha za dobu provozu. Pokud je dostupná, použije se soustava jednotek Home Assistant.",
  "Current cleaning duration measurement, not lifetime total or estimate.":
    "Naměřená doba aktuálního úklidu, nikoli celková doba provozu či odhad.",
  "Defaults to Climate.": "Výchozí název je Klima.",
  "Defaults to Team Tracker or the tracked team name in a pill.":
    "Výchozí název je Team Tracker, případně název sledovaného týmu v kompaktním tlačítku.",
  "Disable remote actions. Device-only assignments monitor status; explicit entity overrides on the selected device are required for commands, along with existing capability checks and confirmations.":
    "Zakázat dálkové akce. Přiřazení pouze zařízení slouží ke sledování stavu; pro příkazy jsou nutné výslovné entity vybraného zařízení a nadále platí kontroly podporovaných funkcí a potvrzení.",
  "Enrich weather conditions with uniquely matched local readings. Missing or ambiguous assignments can be overridden below.":
    "Doplňte počasí o jednoznačně přiřazené místní hodnoty. Chybějící či nejednoznačné přiřazení lze upravit níže.",
  "Events per page (default 12).": "Události na stránce (výchozí hodnota 12).",
  "Explicit optional remote selection; use only a compatible select entity.":
    "Výslovný volitelný dálkový výběr; použijte pouze kompatibilní entitu select.",
  "Explicit same-device station button; docked and idle only, with confirmation.":
    "Výslovné tlačítko stanice na stejném zařízení; pouze v klidu a v dokovací stanici, s potvrzením.",
  "Full scoreboard is the default. Auto adapts to allocated width; Embedded game details belongs inside an existing drawer.":
    "Výchozí je plná výsledková tabule. Automatický režim se přizpůsobí dostupné šířce; vložené podrobnosti zápasu patří do existujícího výsuvného panelu.",
  "How long to keep a detected camera selected (default 40 seconds).":
    "Jak dlouho zůstane vybrána kamera po detekci (výchozí hodnota 40 sekund).",
  "Include observed rain status when raining, or when a wet provider condition differs from the local observation. Measured rainfall remains visible when available.":
    "Zahrnout pozorovaný stav deště, když prší nebo když se deštivý stav poskytovatele liší od místního pozorování. Naměřené srážky zůstanou zobrazené, pokud jsou dostupné.",
  "Leave blank for the appliance kind name.":
    "Ponechte prázdné pro název typu spotřebiče.",
  "Leave blank for the standard appliance icon.":
    "Ponechte prázdné pro standardní ikonu spotřebiče.",
  "Leave blank to use the viewer’s local time zone.":
    "Ponechte prázdné pro místní časové pásmo uživatele.",
  "Measured or provider-estimated concentration in µg/m³, not pollutant AQI.":
    "Naměřená nebo poskytovatelem odhadovaná koncentrace v µg/m³, nikoli AQI znečišťující látky.",
  "No sensor or entity is required. Approximate moon phase and illumination are calculated locally; horizon and rise/set estimates use the Home Assistant location and time zone.":
    "Senzor ani entita nejsou nutné. Přibližná fáze a osvětlení Měsíce se vypočítají místně; odhady polohy vůči obzoru, východu a západu využívají polohu a časové pásmo Home Assistant.",
  "One weather entity is enough for conditions and forecasts. Alternatively, configure only a local station with supported readings.":
    "Pro podmínky a předpovědi stačí jedna entita počasí. Alternativně nastavte pouze místní stanici s podporovanými údaji.",
  "Only applies to Home Assistant Sections layouts.":
    "Platí pouze pro rozložení Sekce v Home Assistant.",
  "Only choose a different entity if it provides the requested forecast instead.":
    "Jinou entitu vyberte pouze tehdy, pokud poskytuje požadovanou předpověď.",
  "Only override if the forecast provider differs from the primary source.":
    "Vlastní zdroj nastavte pouze tehdy, pokud se poskytovatel předpovědi liší od hlavního zdroje.",
  "Only set an override when the device assignment is missing or unsuitable.":
    "Vlastní entitu nastavte, pouze pokud přiřazení zařízení chybí nebo není vhodné.",
  "Open the configured drawer from the card and its header instead of a separate trigger when no other card action is selected.":
    "Pokud není vybrána jiná akce karty, otevřít nastavený výsuvný panel z karty a jejího záhlaví namísto samostatného tlačítka.",
  "Opt in to native supported vacuum controls. A verified device is required.":
    "Povolit podporované nativní ovládání vysavače. Je nutné ověřené zařízení.",
  "Optional active-map selection, read-only; not a current room.":
    "Volitelný výběr aktivní mapy, pouze pro čtení; nejde o aktuální místnost.",
  "Optional binary attachment state; not a cleaning mode.":
    "Volitelný binární stav připojení; nejde o režim úklidu.",
  "Optional completion sensor for the Done state.":
    "Volitelný senzor dokončení pro stav Hotovo.",
  "Optional cycle energy consumption in the sensor’s configured unit.":
    "Volitelná spotřeba energie cyklu v nastavené jednotce senzoru.",
  "Optional cycle water consumption in the sensor’s configured unit.":
    "Volitelná spotřeba vody cyklu v nastavené jednotce senzoru.",
  "Optional docking station status sensor.":
    "Volitelný senzor stavu dokovací stanice.",
  "Optional explicit remote command. Existing availability, capability and confirmation checks still apply. With a device selected, all command bindings must belong to it.":
    "Volitelný výslovný dálkový příkaz. Nadále platí kontroly dostupnosti, podporovaných funkcí a potvrzení. Pokud je vybráno zařízení, všechna přiřazení příkazů k němu musí patřit.",
  "Optional explicit remote command. No button is inferred.":
    "Volitelný výslovný dálkový příkaz. Tlačítko se automaticky neodvozuje.",
  "Optional for a clock-only header; no entity is needed to display a clock.":
    "Volitelné pro záhlaví pouze s hodinami; k zobrazení hodin není potřeba entita.",
  "Optional full native or supported installed card at wider allocated widths. The compact pill is the fallback.":
    "Volitelná plná nativní či podporovaná nainstalovaná karta při větší dostupné šířce. Náhradou je kompaktní tlačítko.",
  "Optional local lightning readings; ambiguous roles can be overridden below.":
    "Volitelná místní měření blesků; nejednoznačné role lze přiřadit níže.",
  "Optional percentage reading for the named consumable or maintenance item, read-only.":
    "Volitelná procentní hodnota uvedeného spotřebního materiálu nebo položky údržby, pouze pro čtení.",
  "Optional reported phase, not an estimated stage.":
    "Volitelná hlášená fáze, nikoli odhadovaná.",
  "Optional reported program or course.":
    "Volitelný hlášený program nebo režim.",
  "Optional reported water setting, read-only.":
    "Volitelné hlášené nastavení vody, pouze pro čtení.",
  "Paste one supported native or installed custom card configuration. A static Harborline card needs no child or entity.":
    "Vložte konfiguraci jedné podporované nativní nebo nainstalované vlastní karty. Statická karta Harborline nepotřebuje vloženou kartu ani entitu.",
  "Select a Team Tracker sensor with team_abbr, opponent_abbr and game status attributes. Harborline does not install the feed.":
    "Vyberte senzor Team Tracker s atributy team_abbr, opponent_abbr a stavem zápasu. Harborline datový zdroj neinstaluje.",
  "Select a weather entity that supplies the selected forecast period.":
    "Vyberte entitu počasí, která poskytuje předpověď pro zvolené období.",
  "Select an entity and presentation for each reading. Binary labels and color apply only to binary status; precision and suffix apply only to values.":
    "Pro každou hodnotu vyberte entitu a způsob zobrazení. Binární popisky a barva platí pouze pro binární stav; přesnost a přípona pouze pro hodnoty.",
  "Select an outdoor sensor using the US EPA AQI standard. Indoor relative indexes are not supported. The sensor must provide a fresh observation time, or configure its timestamp below.":
    "Vyberte venkovní senzor používající standard AQI podle US EPA. Vnitřní relativní indexy nejsou podporované. Senzor musí poskytovat aktuální čas měření, případně jej nastavte níže.",
  "Select one card action. If an explicit action is set it takes precedence over the drawer's whole-card action; choose None to use the latter.":
    "Vyberte jednu akci karty. Výslovně nastavená akce má přednost před otevřením výsuvného panelu celou kartou; pro druhou možnost zvolte Žádná.",
  "Select one thermostat device or climate entity per zone. A unique thermostat on the device is selected automatically; if ambiguous, select its entity. The entity friendly name is the default label. Available controls depend on the thermostat capabilities.":
    "Pro každou zónu vyberte jedno zařízení termostatu nebo entitu climate. Jednoznačný termostat zařízení se vybere automaticky; při nejednoznačnosti vyberte jeho entitu. Výchozím popiskem je uživatelský název entity. Dostupné ovládání závisí na funkcích termostatu.",
  "Show decorative icons beside humidity, dew point and pressure.":
    "Zobrazit dekorativní ikony u vlhkosti, rosného bodu a tlaku.",
  "Standard, Compact or Automatic. The editor saves this selection as the compact and responsive settings.":
    "Standardní, kompaktní nebo automatické. Editor tuto volbu uloží jako nastavení compact a responsive.",
  "Supported ranges: 6, 12, 24 and 48 hours.":
    "Podporované rozsahy: 6, 12, 24 a 48 hodin.",
  "Template/helper state supplies the subtitle; optional title, icon, tone, badge and logos attributes supply presentation.":
    "Stav šablony/pomocníka poskytuje podnadpis; volitelné atributy title, icon, tone, badge a logos určují zobrazení.",
  "The editor saves this selection as the inverse hide_forecast setting.":
    "Editor tuto volbu uloží jako opačnou hodnotu nastavení hide_forecast.",
  "Use a relative Home Assistant path such as /lovelace/home.":
    "Použijte relativní cestu v Home Assistant, například /lovelace/home.",
  Television: "Televize",
  "Television device": "Zařízení televize",
  "Media player entity (manual or override)":
    "Entita media player (ručně nebo jako přepsání)",
  "Media player entity": "Entita media player",
  "Show input and sound details": "Zobrazit podrobnosti vstupu a zvuku",
  "Advanced supplemental controls": "Rozšířené doplňkové ovládání",
  "Power on (switch or button, optional)":
    "Zapnutí (spínač nebo tlačítko, volitelné)",
  "Power off (switch or button, optional)":
    "Vypnutí (spínač nebo tlačítko, volitelné)",
  "Choose a television or media player device. A unique media_player on the device is selected automatically; if ambiguous, select its entity.":
    "Vyberte zařízení televize nebo přehrávače. Jednoznačný media_player na zařízení se vybere automaticky; při nejednoznačnosti vyberte jeho entitu.",
  "Explicit media_player entity when no device is selected or to override an ambiguous device.":
    "Výslovná entita media_player, pokud není vybráno zařízení nebo pro přepsání nejednoznačného zařízení.",
  "Defaults to the entity friendly name or Television.":
    "Výchozí je uživatelský název entity nebo Televize.",
  "Opens a drawer with the full source list and sound mode controls when supported.":
    "Otevře výsuvný panel s úplným seznamem vstupů a ovládáním zvukového režimu, pokud je podporováno.",
  "Used only when the media player does not advertise turn on. Must belong to the same device when a device is selected.":
    "Použije se jen tehdy, když media_player nehlásí zapnutí. Při vybraném zařízení musí patřit ke stejnému zařízení.",
  "Used only when the media player does not advertise turn off. Must belong to the same device when a device is selected.":
    "Použije se jen tehdy, když media_player nehlásí vypnutí. Při vybraném zařízení musí patřit ke stejnému zařízení.",
} as const;

export type EditorCopyKey = keyof typeof editorCs;
export const hasEditorCopy = (copy: string): copy is EditorCopyKey =>
  Object.hasOwn(editorCs, copy);

/** New unregistered strings safely retain the English original; tests enforce
 * that every currently supported built-in card schema is covered. */
export function editorCopy(locale: string, copy: string): string {
  return catalogLanguage(locale) === "cs" && hasEditorCopy(copy)
    ? editorCs[copy]
    : copy;
}

/** Only for internally generated diagnostic role labels, never user labels. */
export function editorRoleCopy(locale: string, label: string): string {
  if (catalogLanguage(locale) !== "cs") return label;
  const numbered = /^(.+) (\d+)$/.exec(label);
  const role = numbered?.[1] ?? label;
  const capitalized = role[0]?.toUpperCase() + role.slice(1);
  const localized = editorCopy(locale, role);
  const translated =
    localized === role ? editorCopy(locale, capitalized) : localized;
  return numbered ? translated + " " + numbered[2] : translated;
}
