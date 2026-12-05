/**
 * Registre des pages d'entrée (lot G). Source unique : les HTML générés, le sitemap, le tiroir
 * et la bascule d'adresse en dérivent. Tous les textes sont livrés tels quels, en anglais.
 */

export interface PageView { lon: number; lat: number; d: number }

/** Intertitre et paragraphes d'une section supplémentaire du « Read more ». */
export interface PageSection { heading: string; paragraphs: string[] }

/** Figure statique du « Read more » ; `after` = index du paragraphe de `body` qui la précède. */
export interface PageFigure { src: string; alt: string; caption: string; width: number; height: number; after: number }

/** Épingle de page (affichage seulement, jamais écrite dans l'URL ni dans le HTML statique). */
export interface PagePin { lon: number; lat: number; name: string }

export interface PageDef {
  /** "" pour l'accueil, sinon "temperature-map"… */
  slug: string;
  kind: "home" | "layer" | "region";
  /** Id de LAYERS, ou null (aucune couche). */
  layer: string | null;
  /** true : vent allumé sauf reduced-motion (spec §5) ; false : éteint, sauf l'accueil (défaut du site). */
  windForced: boolean;
  /** null : vue par défaut du site. */
  view: PageView | null;
  title: string;
  description: string;
  h1: string;
  summary: string;
  /** Paragraphes du « Read more », texte brut. */
  body: string[];
  /** Sections après le body (pages longues). */
  sections?: PageSection[];
  figure?: PageFigure;
  pin?: PagePin;
  menuLabel: string;
  /** Chemin absolu depuis la racine. */
  ogImage: string;
  ogAlt: string;
  /** Slugs liés, en fin de « Read more ». */
  related: string[];
}

/** Tous les paragraphes de la page : body puis sections. */
export function pageParagraphs(p: PageDef): string[] {
  return [...p.body, ...(p.sections ?? []).flatMap((s) => s.paragraphs)];
}

export const SITE = "https://globelayers.com";

export function pagePath(p: PageDef): string {
  return p.slug === "" ? "/" : `/${p.slug}/`;
}

const OG = "/og.jpg";

export const PAGES: readonly PageDef[] = [
  {
    slug: "", kind: "home", layer: "temp", windForced: false, view: null,
    title: "GlobeLayers — Live 3D Weather Globe",
    description: "Interactive 3D weather globe with a 48-hour forecast: temperature, wind, clouds, rain, pressure, humidity and air quality worldwide, from NOAA GFS data.",
    h1: "GlobeLayers, a live 3D weather globe",
    summary: "Pick a layer from the layer menu at the bottom, search a town with the magnifier, tap the pin for your own location, the camera to save an image, and drag the slider to move through the next 48 hours. The ? button explains the data.",
    body: [
      "GlobeLayers draws the weather of the whole planet on one rotating globe. Drag to turn it, scroll or pinch to zoom, and open the layer menu to switch between temperature, wind, clouds, rain, pressure, humidity, PM2.5, dust and snow.",
      "To find a place, use the magnifier: it searches every town above 1,000 inhabitants. The pin button centres the globe on where you are. Your position is read once by your browser and never leaves it, and it is never written into a link or a saved image.",
      "The slider at the bottom steps through the forecast, three hours at a time, over two days. Press play to watch the weather move. The camera button saves what you see as an image, or shares it, and the address bar keeps your view so a link opens the same place. Three switches next to the layer menu turn on the animated wind, place names and rivers.",
      "Weather fields come from the NOAA GFS model at 0.25 degree resolution, and the air quality layers from NOAA GEFS-Aerosols. The data refreshes four times a day. Each map page of this site opens the globe on one layer, and the menu in the top left lists them all.",
    ],
    menuLabel: "How to use", ogImage: OG, ogAlt: "3D globe showing world temperature and animated wind over Europe and the Atlantic",
    related: ["temperature-map", "wind-map", "rain-map"],
  },
  {
    slug: "temperature-map", kind: "layer", layer: "temp", windForced: false, view: null,
    title: "World Temperature Map: Live Forecast on a 3D Globe",
    description: "World temperature map on an interactive 3D globe: air temperature 2 m above ground, in degrees Celsius, with a 48-hour forecast from NOAA GFS.",
    h1: "World temperature map",
    summary: "Air temperature two metres above the ground, in degrees Celsius. Warm tones mark hot regions, cold tones the frozen ones; use the slider to see how the day and night cycle sweeps across the globe.",
    body: [
      "This map shows the air temperature measured two metres above the ground, the same height as a standard weather station. Values are in degrees Celsius and come from the NOAA GFS forecast model, computed on a grid of 0.25 degrees, which is roughly 28 kilometres at the equator.",
      "Read the colour bar on the side of the globe: deep blue and violet are well below freezing, green and yellow are mild, orange and red are hot. Hover or tap anywhere to read the exact value at that point.",
      "Look for the daily rhythm. As the slider moves through the forecast, a band of warmth follows the sun around the planet, and deserts swing between hot afternoons and cool nights far more than oceans do. Continental interiors in winter, such as Siberia and northern Canada, hold the lowest values outside Antarctica.",
      "The model runs four times a day. Every run covers 48 hours in steps of 3 hours, and the globe blends smoothly between those steps, so the animation looks continuous. Temperature is the starting layer of the site, which makes it a good place to learn the controls.",
    ],
    menuLabel: "Temperature", ogImage: "/og/temperature-map.jpg", ogAlt: "Temperature map on a 3D globe",
    related: ["europe-heatwave-map", "antarctica-temperature-map", "arctic-temperature-map", "snow-map"],
  },
  {
    slug: "wind-map", kind: "layer", layer: null, windForced: true, view: null,
    title: "Global Wind Map: Animated Streamlines on a 3D Globe",
    description: "Global wind map with animated streamlines of the wind 10 m above ground, on an interactive 3D globe with a 48-hour forecast from NOAA GFS.",
    h1: "Global wind map",
    summary: "Thousands of moving streamlines show how the air flows 10 metres above the surface. Hover over the globe to read wind speed and direction at any point, and use the slider to watch the flow change.",
    body: [
      "Each moving line on this globe follows the wind at 10 metres above the ground, the standard height for surface wind. Particles drift along the flow and leave a short trail, so fast air shows up as long, bright streaks and calm areas look almost still.",
      "Hover over the globe, or tap on a phone, to read the speed and direction of the wind at that spot. The data comes from the NOAA GFS model at 0.25 degree resolution and is updated four times a day.",
      "A few patterns are worth finding. Near the equator the trade winds blow steadily from the east. At mid-latitudes the flow turns into the strong westerlies, with waves and swirls that mark passing storms. Around the poles the circulation tightens into large vortices.",
      "Press play on the timeline to see the next 48 hours in steps of 3 hours. The motion between steps is blended, so storms appear to travel rather than jump. If your device asks for reduced animation, the wind starts switched off, and you can turn it on with the Wind switch.",
    ],
    menuLabel: "Wind", ogImage: "/og/wind-map.jpg", ogAlt: "Animated wind streamlines on a 3D globe",
    related: ["global-wind-patterns", "pressure-map", "atlantic-hurricane-map", "pacific-typhoon-map"],
  },
  {
    // Page « cours » (spec lot H §7) : vue propre sur l'Atlantique, jamais null, sinon c'est le globe de wind-map.
    slug: "global-wind-patterns", kind: "layer", layer: null, windForced: true, view: { lon: -35, lat: 25, d: 2.2 },
    title: "Global Wind Patterns Explained: Cells, Trade Winds, Westerlies",
    description: "How the global wind belts work: Hadley, Ferrel and polar cells, trade winds, westerlies and the Coriolis effect, with a diagram and a live 3D wind globe.",
    h1: "Global wind patterns explained",
    summary: "Live animated wind over the Atlantic, from the steady trade winds near the tropics to the stormy westerlies further north. Open Read more for a short lesson on why the planet's winds blow in belts, with a diagram.",
    body: [
      "Wind is air moving from one place to another, and on the scale of the whole planet two things drive it. The first is uneven heating: the sun warms the tropics far more than the poles, so warm air rises near the equator while cold, dense air sinks near the poles, and the atmosphere keeps carrying heat towards the poles. The second is the rotation of the Earth, which turns moving air sideways. Together they split the winds of each hemisphere into a few broad belts that blow in a fairly regular direction.",
    ],
    figure: {
      src: "/figures/global-wind-patterns.svg",
      alt: "Diagram of the three-cell model of the global circulation. In each hemisphere a Hadley, a Ferrel and a polar cell of rising and sinking air sit side by side, with low pressure at the equator and near 60 degrees, high pressure near 30 degrees and at the poles, and the trade winds, westerlies and polar easterlies blowing at the surface.",
      caption: "The idealised three-cell model. Left: a side view from pole to pole, with the ground on the left and height increasing to the right, up to the dashed line about 10 to 15 kilometres up; the loops show air rising, moving and sinking. Right: the surface winds seen on a map with north at the top. H marks high pressure, L low pressure.",
      width: 560, height: 650, after: 0,
    },
    sections: [
      {
        heading: "The three cells",
        paragraphs: [
          "Scientists describe the average circulation of each hemisphere with three loops of moving air, called cells. Each one turns like a slow conveyor belt: air rises in one place, flows at high altitude, sinks somewhere else and returns along the ground.",
          "The Hadley cell covers the tropics, from the equator to about 30 degrees of latitude. Heated air rises near the equator, spreads towards the pole 10 to 15 kilometres up, cools and sinks around 30 degrees. Sinking air warms as it is compressed and becomes very dry, which is why many great deserts, such as the Sahara and the Australian outback, lie near this latitude.",
          "The polar cell is the smallest. Very cold air sinks over the pole, spreads outwards near the ground and rises again near 60 degrees, where it meets milder air. Between the two, from about 30 to 60 degrees, lies the Ferrel cell. Heating does not drive it directly: it turns like a gear wheel between its neighbours, and in the real atmosphere passing storms constantly break it up.",
          "Where air rises, pressure at the ground is low and clouds and rain are common, along the equator and near 60 degrees. Where air sinks, pressure is high and skies are often clear. This happens over the poles and near 30 degrees, a belt sailors called the horse latitudes.",
        ],
      },
      {
        heading: "Trade winds and the doldrums",
        paragraphs: [
          "Near the ground, the Hadley cell sends air back towards the equator, from the high pressure near 30 degrees to the low pressure at the equator. The rotation of the Earth bends it westwards, so it comes from the north-east in the northern hemisphere and from the south-east in the southern hemisphere. These are the trade winds, named in the age of sail for the reliable route they gave across the oceans.",
          "The trade winds of both hemispheres meet in the Intertropical Convergence Zone, or ITCZ. There the air rises in towering thunderclouds and the surface wind is often weak and changeable, which is why sailors called this belt the doldrums. The ITCZ follows the sun, moving north in July and south in January, and over land it swings further, bringing the rainy seasons of West Africa and the Asian monsoon.",
        ],
      },
      {
        heading: "The westerlies and the jet stream",
        paragraphs: [
          "Between about 30 and 60 degrees, surface air moves towards the pole and is bent eastwards. The result is the westerlies, which come mainly from the south-west in the northern hemisphere and from the north-west in the southern hemisphere. They carry weather from west to east, so a storm over the Atlantic often reaches Europe a day or two later.",
          "The westerlies are far less regular than the trade winds, full of the lows and highs that make mid-latitude weather so changeable. About 9 to 12 kilometres up, a narrow ribbon of very fast air called the jet stream runs along the boundary between cold polar air and warmer air. It can exceed 200 kilometres per hour and meanders in large waves that steer the storms below. In the southern oceans, with little land in the way, the westerlies are so strong that sailors named them the Roaring Forties.",
        ],
      },
      {
        heading: "Polar easterlies",
        paragraphs: [
          "Around the poles, cold dense air flows away from the polar high towards about 60 degrees. Turned by the rotation of the Earth, it arrives from the east: these are the polar easterlies. They are weaker and less steady than the trade winds, especially in the Arctic, where land and sea make the pattern messy. Where they meet the westerlies, cold and mild air collide along the polar front, the birthplace of many mid-latitude storms.",
        ],
      },
      {
        heading: "The Coriolis effect",
        paragraphs: [
          "Why does air not blow straight from high to low pressure? Because the ground underneath is turning. A point on the equator travels at about 1,670 kilometres per hour as the Earth spins, while a point near a pole barely moves. Air crossing the planet keeps its own motion, so seen from the ground its path seems to curve. This apparent deflection is the Coriolis effect.",
          "In the northern hemisphere moving air is turned to the right, and in the southern hemisphere to the left. The effect is zero at the equator and strongest at the poles. It explains why the trade winds come from the east, why the westerlies come from the west, and why large storms spin anticlockwise around a low in the northern hemisphere and clockwise in the southern. It is far too weak to decide which way water drains from a sink.",
        ],
      },
      {
        heading: "Seeing it on the globe",
        paragraphs: [
          "The globe opens over the Atlantic with the animated wind switched on. Look for the steady, almost parallel streaks blowing from the north-east between West Africa and the Caribbean: the trade winds. Follow them south to where the flow turns weak and patchy near the ITCZ. Then look north of about 35 degrees, where the lines bend into swirls moving east: the westerlies and their storms.",
          "In class, ask students to find each belt and estimate its latitude, then compare with the diagram. Drag the slider to step through the next 48 hours and watch the westerly storms travel while the trade winds hardly change. Open the pressure map to find the high near the Azores, and turn the globe to the southern oceans to check that the pattern is mirrored. Remember that the three cells are an average: on any real day there are waves, monsoons and storms, and that difference is a good start for discussion.",
        ],
      },
    ],
    menuLabel: "Wind patterns", ogImage: "/og/global-wind-patterns.jpg", ogAlt: "Animated wind over the Atlantic on a 3D globe, with the trade winds and the westerlies",
    related: ["wind-map", "pressure-map", "atlantic-hurricane-map", "sahara-dust-forecast"],
  },
  {
    slug: "cloud-map", kind: "layer", layer: "clouds", windForced: false, view: null,
    title: "World Cloud Cover Map: Live Clouds on a 3D Globe",
    description: "World cloud cover map on a 3D globe: total cloud cover in percent, with a 48-hour forecast from NOAA GFS. See where skies are clear or overcast.",
    h1: "World cloud cover map",
    summary: "Total cloud cover as a percentage of the sky. White means overcast, transparent means clear sky. Slide through the forecast to follow fronts and storm systems as they cross the oceans.",
    body: [
      "This layer shows total cloud cover, the share of the sky covered by cloud of any height, from 0 percent for a clear sky to 100 percent for a full overcast. The values are forecast by the NOAA GFS model on a 0.25 degree grid.",
      "The more opaque the white, the thicker the cover. Hover or tap to read the percentage at one point. Keep in mind that the value says how much of the sky is covered, not whether it will rain; the rain layer answers that question.",
      "Several shapes are easy to spot. Long comma-shaped bands mark fronts attached to storm systems at mid-latitudes. A belt of cloud near the equator follows the zone where warm air rises. Large clear areas sit over the subtropical deserts and the high-pressure zones over the oceans.",
      "Each model run gives 48 hours of forecast in 3-hour steps, and there are four runs a day. Drag the slider to see cloud bands move east, or press play and watch a whole system cross an ocean in a few seconds.",
    ],
    menuLabel: "Clouds", ogImage: "/og/cloud-map.jpg", ogAlt: "Cloud cover map on a 3D globe",
    related: ["rain-map", "humidity-map", "pressure-map"],
  },
  {
    slug: "rain-map", kind: "layer", layer: "rain", windForced: false, view: null,
    title: "World Rain Map: Precipitation Forecast on a 3D Globe",
    description: "World rain map on a 3D globe: precipitation rate in mm/h with a 48-hour forecast from NOAA GFS. See where heavy rain is falling now and next.",
    h1: "World rain and precipitation map",
    summary: "Precipitation rate in millimetres per hour. Blue patches are light rain, stronger colours mean heavier downpours. Move the slider to see where the rain is heading in the next two days.",
    body: [
      "The rain layer shows the precipitation rate, in millimetres per hour, forecast by the NOAA GFS model on a 0.25 degree grid. Rain, snow and other falling water are all counted. One millimetre of rain over one hour is a light shower; ten or more is a heavy downpour.",
      "Colours start with pale blue for drizzle and move to deeper and warmer tones as the rate rises. Areas without colour have little or no precipitation at that moment. Hover or tap on the globe to read the value at a point.",
      "Look for the long rain bands of mid-latitude storms, the narrow ribbon of showers along the equator, and the seasonal monsoon systems over South and Southeast Asia. Dry zones, such as the Sahara and the Atacama, stay empty for days.",
      "The map is a forecast, not a radar. It shows what the model expects, and small, intense storms are smoothed out at this resolution. Each run covers 48 hours in 3-hour steps and is refreshed four times a day.",
    ],
    menuLabel: "Rain", ogImage: "/og/rain-map.jpg", ogAlt: "Rain and precipitation map on a 3D globe",
    related: ["amazon-rainfall-map", "atlantic-hurricane-map", "pacific-typhoon-map", "cloud-map"],
  },
  {
    slug: "pressure-map", kind: "layer", layer: "pressure", windForced: true, view: null,
    title: "Sea Level Pressure Map: Isobars on a 3D Globe",
    description: "Sea level pressure map with isobars on a 3D globe: mean sea-level pressure in hPa and a 48-hour forecast from NOAA GFS. Spot highs and lows easily.",
    h1: "Sea level pressure map",
    summary: "Mean sea-level pressure in hectopascals, drawn with isobars every 4 hPa. Tight circles of low pressure mark storms; broad highs bring settled weather. The animated wind shows how the air spirals around them.",
    body: [
      "Pressure is the weight of the air above you. To compare places at different altitudes, forecasters convert it to what it would be at sea level. This map shows that value in hectopascals, hPa, with thin isobars drawn every 4 hPa. The data comes from the NOAA GFS model on a 0.25 degree grid.",
      "Average sea-level pressure is about 1013 hPa. Values well below that mark low-pressure systems, where air rises, clouds build and rain is likely. Values well above it mark highs, which usually bring clear and calm weather.",
      "Isobars work like contour lines on a hill. The closer they are together, the steeper the pressure change and the stronger the wind. In the northern hemisphere the air circulates anticlockwise around a low and clockwise around a high; in the southern hemisphere it is the other way round.",
      "The animated wind is drawn on top, so you can watch the circulation form. Press play on the timeline to see lows deepen and move over 48 hours, with a new forecast run four times a day.",
    ],
    menuLabel: "Pressure", ogImage: "/og/pressure-map.jpg", ogAlt: "Sea level pressure and isobars on a 3D globe",
    related: ["wind-map", "atlantic-hurricane-map", "pacific-typhoon-map"],
  },
  {
    slug: "humidity-map", kind: "layer", layer: "humidity", windForced: false, view: null,
    title: "World Humidity Map: Relative Humidity on a 3D Globe",
    description: "World humidity map on a 3D globe: relative humidity 2 m above ground, in percent, with a 48-hour forecast from NOAA GFS. Find the driest and muggiest air.",
    h1: "World humidity map",
    summary: "Relative humidity two metres above the ground, in percent. Low values mean dry air, high values mean air close to saturation. Slide through the forecast to see humid air spread and dry air return.",
    body: [
      "Relative humidity tells you how much water vapour the air holds compared with the most it could hold at its current temperature. This map shows it at two metres above the ground, in percent, using the NOAA GFS forecast on a 0.25 degree grid.",
      "A value near 100 percent means the air is almost saturated, and fog, dew or cloud can form. A value under 30 percent means very dry air, which is typical of deserts and of cold continental winters. Hover or tap to read the figure at any point.",
      "Because relative humidity depends on temperature, it changes strongly over a day. Air that is nearly saturated at dawn can feel dry by mid-afternoon, even though the amount of water in it has not changed. Step through the forecast and notice the patterns follow the sun.",
      "Tropical oceans and rainforests stay humid almost all the time, while the subtropical deserts are among the driest areas. Each forecast run covers 48 hours in 3-hour steps and the data is renewed four times a day.",
    ],
    menuLabel: "Humidity", ogImage: "/og/humidity-map.jpg", ogAlt: "Relative humidity map on a 3D globe",
    related: ["cloud-map", "rain-map", "temperature-map"],
  },
  {
    slug: "air-quality-map", kind: "layer", layer: "pm25", windForced: false, view: null,
    title: "World Air Quality Map: PM2.5 Forecast on a 3D Globe",
    description: "World air quality map on a 3D globe: PM2.5 fine particles near the surface in µg/m³, with a 48-hour forecast from NOAA GEFS-Aerosols.",
    h1: "World air quality map (PM2.5)",
    summary: "Fine particles (PM2.5) near the surface, in micrograms per cubic metre. Clean air is transparent; green, yellow, orange, red and purple mark increasingly polluted air. Use the slider to follow smoke and haze as they drift.",
    body: [
      "PM2.5 means particles smaller than 2.5 micrometres, small enough to be breathed deep into the lungs. This layer shows their concentration near the surface in micrograms per cubic metre, forecast by the NOAA GEFS-Aerosols model, which simulates how particles are emitted, carried and removed.",
      "Colours begin to appear above a few micrograms and climb to deep tones for very polluted air. As a rough reference, the World Health Organization recommends an annual average below 5 micrograms per cubic metre. Hover or tap to read the value at one point.",
      "The map covers all sources the model includes, such as smoke from fires, dust, sea salt and the emissions of cities and industry. Expect hot spots over densely populated and industrial regions, plumes of smoke downwind of large fires, and haze that follows the wind for hundreds of kilometres.",
      "This is a model forecast on a coarse grid, not a measurement from a sensor, so it describes regional patterns rather than a particular street. The forecast runs four times a day, and each run reaches 48 hours in 3-hour steps.",
    ],
    menuLabel: "Air quality (PM2.5)", ogImage: "/og/air-quality-map.jpg", ogAlt: "PM2.5 air quality map on a 3D globe",
    related: ["india-air-quality-map", "dust-forecast", "wind-map"],
  },
  {
    slug: "dust-forecast", kind: "layer", layer: "dust", windForced: false, view: null,
    title: "World Dust Forecast Map: Desert Dust on a 3D Globe",
    description: "World dust forecast on a 3D globe: desert dust near the surface in µg/m³ with a 48-hour forecast from NOAA GEFS-Aerosols. Follow dust plumes across oceans.",
    h1: "World dust forecast",
    summary: "Mineral dust lifted from deserts, shown near the surface in micrograms per cubic metre. Look for plumes leaving the Sahara and the Gobi, and press play to watch them move over the next two days.",
    body: [
      "Strong winds over bare, dry ground lift fine mineral particles into the air. This layer shows that dust near the surface in micrograms per cubic metre, forecast by the NOAA GEFS-Aerosols model on a global grid.",
      "The biggest source on Earth is the Sahara, followed by the Arabian Peninsula, central Asia and the Gobi. Dust from these regions can travel thousands of kilometres. Saharan plumes cross the Atlantic towards the Caribbean and South America, while Asian dust can reach the Pacific.",
      "Dust matters for several reasons. It reduces visibility, it can trigger breathing problems, it settles on snow and darkens it, and it delivers minerals to distant oceans and forests. A strong event shows up on the map as a broad, dense tongue extending from the source.",
      "Compare this map with the animated wind to see what drives each outbreak. The forecast is refreshed four times a day and covers 48 hours in 3-hour steps, so the plume moves smoothly when you press play.",
    ],
    menuLabel: "Dust", ogImage: "/og/dust-forecast.jpg", ogAlt: "Dust forecast map on a 3D globe",
    related: ["sahara-dust-forecast", "air-quality-map", "wind-map"],
  },
  {
    slug: "sahara-dust-forecast", kind: "region", layer: "dust", windForced: false,
    view: { lon: -5, lat: 20, d: 2.0 },
    title: "Sahara Dust Forecast: Plumes Over the Atlantic",
    description: "Sahara dust forecast on a 3D globe: watch dust plumes leave West Africa and cross the Atlantic, with a 48-hour forecast from NOAA GEFS-Aerosols.",
    h1: "Sahara dust forecast",
    summary: "The globe is centred on North Africa and the eastern Atlantic. Look for tongues of dust leaving the coast of West Africa and drifting west; press play to see where they go in the next two days.",
    body: [
      "The Sahara is the largest source of mineral dust in the world, and the globe here is centred on it. Dust is lifted when strong winds blow over dry, loose ground, especially in the Bodele Depression in Chad and across Mauritania, Mali and Algeria.",
      "On the map, look for a pale-to-dense tongue that leaves the African coast between about 10 and 25 degrees north. This is the Saharan Air Layer, a mass of hot, dry, dusty air that rides above the cooler air near the sea surface and moves west across the tropical Atlantic.",
      "Plumes can reach the Caribbean, the Gulf of Mexico and northern South America in about five to seven days. Along the way they haze the sky, produce red sunsets and lower air quality. Over the Amazon, the dust brings phosphorus that fertilises the forest.",
      "Another route runs north, when southerly winds push dust over the Mediterranean towards Spain, Italy and further into Europe. Switch on Wind to see which flow carries the dust. The values are in micrograms per cubic metre, and the forecast shows 48 hours in 3-hour steps.",
    ],
    menuLabel: "Sahara dust", ogImage: "/og/sahara-dust-forecast.jpg", ogAlt: "Saharan dust plumes over the Atlantic on a 3D globe",
    related: ["dust-forecast", "air-quality-map", "wind-map"],
  },
  {
    slug: "europe-heatwave-map", kind: "region", layer: "temp", windForced: false,
    view: { lon: 12, lat: 48, d: 1.8 },
    title: "Europe Heatwave Map: Temperature Forecast on a 3D Globe",
    description: "Europe heatwave map on a 3D globe: 2 m air temperature across the continent with a 48-hour forecast from NOAA GFS. Spot hot air masses early.",
    h1: "Europe heatwave map",
    summary: "The globe is centred on Europe. Orange and red tones over the continent mark hot air masses; step through the next two days to see whether the heat is growing, shifting or fading.",
    body: [
      "This view is centred on Europe and shows the air temperature two metres above the ground, in degrees Celsius, from the NOAA GFS model. A heatwave is a spell of unusually high temperatures lasting several days, so the goal here is to recognise one forming.",
      "A typical event starts when a stable area of high pressure settles over the region and a southerly flow pulls hot air north from Africa. On the map, the first sign is a wide patch of orange and red spreading over Iberia, France or Italy, with little cloud over it.",
      "Use the slider to check how the hot air moves. Over 48 hours you can see whether the heat spreads towards Germany and Central Europe, stays in place, or is pushed away by a cooler Atlantic front. Compare daytime and night-time to spot tropical nights, when temperatures remain high after dark.",
      "Remember that the scale is in absolute temperature, not in comparison with the local average, and the grid is 0.25 degrees, so cities and valleys can be warmer than the map shows. The forecast is renewed four times a day.",
    ],
    menuLabel: "Europe heatwave", ogImage: "/og/europe-heatwave-map.jpg", ogAlt: "Europe temperature map on a 3D globe",
    related: ["temperature-map", "pressure-map", "wind-map", "europe-temperature-map"],
  },
  {
    slug: "europe-temperature-map", kind: "region", layer: "temp", windForced: false,
    view: { lon: 12, lat: 52, d: 1.9 },
    title: "Europe Temperature Map: Live Forecast on a 3D Globe",
    description: "Europe temperature map on a 3D globe: 2 m air temperature from Iceland to the Urals in every season, with a 48-hour forecast from NOAA GFS.",
    h1: "Europe temperature map",
    summary: "The globe is centred on Europe. Mild tones along the Atlantic coast and colder ones towards Russia show the contrast between west and east; slide through two days to watch day and night sweep across the continent.",
    body: [
      "This view frames Europe from Iceland and Portugal to the Urals and shows the air temperature two metres above the ground, in degrees Celsius, from the NOAA GFS model. It is meant for every season, not only for hot or cold spells.",
      "The first pattern to look for is the gradient from south to north: the Mediterranean coasts are usually the warmest part of the map and northern Scandinavia the coldest. In winter a second contrast often matters more, from west to east. Air coming off the Atlantic, warmed by the North Atlantic Current, the extension of the Gulf Stream, keeps Ireland, Britain and western France mild, while Poland, Belarus and western Russia sit under much colder continental air.",
      "Summer reverses the role of the sea. Inland areas such as the Spanish plateau, the Po Valley and the Hungarian plain heat up far more by day than the coasts, then cool more at night. Move the slider across a full day to compare the swing of the interior with the steadier seaside.",
      "On calm winter nights cold air drains into valleys and basins and can stay trapped under warmer air for days. The grid of 0.25 degrees, about 28 kilometres, mostly smooths away these inversions, and it blends mountain summits with their valleys, so the Alps look milder on the map than on their peaks. For hot spells, the heatwave page linked below gives a closer view.",
    ],
    menuLabel: "Europe", ogImage: "/og/europe-temperature-map.jpg", ogAlt: "Europe temperature on a 3D globe, from the Atlantic to Russia",
    related: ["europe-heatwave-map", "temperature-map", "alps-snow-forecast", "scandinavia-snow-forecast"],
  },
  {
    slug: "atlantic-hurricane-map", kind: "region", layer: "rain", windForced: true,
    view: { lon: -55, lat: 22, d: 2.0 },
    title: "Atlantic Hurricane Map: Wind and Rain on a 3D Globe",
    description: "Atlantic hurricane map on a 3D globe: animated wind and rain over the tropical Atlantic, with a 48-hour forecast from NOAA GFS.",
    h1: "Atlantic hurricane wind and rain map",
    summary: "The globe looks at the tropical Atlantic with the wind switched on over the rain layer. A hurricane shows up as a tight spiral of fast streamlines wrapped in curved bands of heavy rain.",
    body: [
      "Hurricanes form over warm tropical water, mostly between June and November, and this view is centred on the region where they develop. It combines animated surface wind with rainfall, so you can recognise a strong system by its shape.",
      "A mature storm has two signs. In the rain layer it appears as curved bands of heavy rain spiralling into a compact centre. In the wind, streamlines circle that centre anticlockwise, and the fastest air forms a ring close to it. Switch to the Pressure layer to see the very low centre, often below 980 hPa.",
      "Weaker systems look like open waves or broad, loose swirls of scattered showers. They may or may not develop. Watch how the swirl tightens as you move through the forecast, and how the flow of the surrounding trade winds steers it west.",
      "This is a global model with a 0.25 degree grid, around 28 kilometres, which is too coarse to resolve the sharp core of a storm, so winds in the centre are underestimated. For official warnings and the position of named storms, always rely on national hurricane services.",
    ],
    menuLabel: "Atlantic hurricanes", ogImage: "/og/atlantic-hurricane-map.jpg", ogAlt: "Wind and rain over the tropical Atlantic on a 3D globe",
    related: ["rain-map", "wind-map", "pressure-map", "pacific-typhoon-map"],
  },
  {
    slug: "pacific-typhoon-map", kind: "region", layer: "rain", windForced: true,
    view: { lon: 135, lat: 20, d: 2.0 },
    title: "Pacific Typhoon Map: Wind and Rain on a 3D Globe",
    description: "Pacific typhoon map on a 3D globe: animated wind and rain over the western Pacific, with a 48-hour forecast from NOAA GFS.",
    h1: "Western Pacific typhoon wind and rain map",
    summary: "The globe looks at the western Pacific, with animated wind over the rain layer. A typhoon appears as a closed spiral of strong wind wrapped in curved bands of heavy rain, usually heading west or north-west.",
    body: [
      "The western Pacific is the most active region in the world for tropical cyclones, called typhoons there. They can form in any month, though most appear between July and November, over water warmer than about 26 degrees.",
      "To spot one, look for curved bands of heavy rain spiralling into a compact centre. Then look at the wind: the streamlines should turn anticlockwise around that centre, with the fastest flow packed on one side, often the side facing the direction of travel. Switch to the Pressure layer to see the deep low at its core, well under 1000 hPa.",
      "Typhoons usually move west or north-west along the southern edge of a subtropical high, then recurve towards Japan, Korea or China as they meet the westerlies. Press play on the timeline to see how the pattern shifts in the next 48 hours.",
      "The model grid is 0.25 degrees, so this map gives the broad picture, not the exact intensity at the centre. Do not use it for safety decisions; follow the bulletins of national meteorological agencies for warnings, forecasts and the official names of storms.",
    ],
    menuLabel: "Pacific typhoons", ogImage: "/og/pacific-typhoon-map.jpg", ogAlt: "Wind and rain over the western Pacific on a 3D globe",
    related: ["rain-map", "wind-map", "pressure-map", "atlantic-hurricane-map"],
  },
  {
    slug: "india-air-quality-map", kind: "region", layer: "pm25", windForced: false,
    view: { lon: 80, lat: 22, d: 1.8 },
    title: "India Air Quality Map: PM2.5 Forecast on a 3D Globe",
    description: "India air quality map on a 3D globe: PM2.5 fine particles across the subcontinent with a 48-hour forecast from NOAA GEFS-Aerosols.",
    h1: "India air quality map (PM2.5)",
    summary: "The globe is centred on India. The densest tones usually sit over the Indo-Gangetic Plain; slide through the forecast to see whether the haze thickens, drifts east or clears.",
    body: [
      "India is home to some of the most polluted air on Earth, and this view centres on it. The map shows PM2.5, fine particles smaller than 2.5 micrometres, near the surface in micrograms per cubic metre, forecast by the NOAA GEFS-Aerosols model.",
      "The pattern to look for is a broad band of dense colour across the Indo-Gangetic Plain, from Punjab and Delhi through Uttar Pradesh and Bihar to Bangladesh. The Himalayas on the north side and a shallow layer of cool air near the ground trap the particles, especially in winter.",
      "Seasons change the picture. From October to November smoke from crop burning in the north-west adds to city emissions. In spring, dust from the Thar Desert and the Arabian Peninsula adds more particles. In the summer monsoon, heavy rain washes the air and the map clears.",
      "The model works on a coarse grid, so it shows regional haze rather than the level on a single street, which can differ a lot. Press play to see 48 hours in steps of 3 hours, and switch on Wind to understand where the haze is travelling.",
    ],
    menuLabel: "India air quality", ogImage: "/og/india-air-quality-map.jpg", ogAlt: "PM2.5 over India on a 3D globe",
    related: ["air-quality-map", "dust-forecast", "wind-map"],
  },
  {
    slug: "antarctica-temperature-map", kind: "region", layer: "temp", windForced: false,
    view: { lon: 0, lat: -89, d: 2.2 },
    title: "Antarctica Temperature Map: Live Forecast on a 3D Globe",
    description: "Antarctica temperature map on a 3D globe: 2 m air temperature over the South Pole and the ice sheet, with a 48-hour forecast from NOAA GFS.",
    h1: "Antarctica temperature map",
    summary: "The globe looks straight down on the South Pole. The deep blue and violet over the interior is the coldest air on the planet; the coast and the sea ice edge are far milder.",
    body: [
      "Antarctica is the coldest, driest and windiest continent. The globe here looks straight down at the South Pole and shows the air temperature at two metres above the ground, in degrees Celsius, from the NOAA GFS model.",
      "Find the high plateau of East Antarctica, a dome of ice more than 3,000 metres high. Its interior holds the lowest values on the map, often below minus 50 degrees in winter. The coldest air ever measured on Earth, near minus 90 degrees, was recorded on this plateau.",
      "The coast is much milder. Around the margin and over the Antarctic Peninsula, which reaches towards South America, temperatures can sit close to freezing in summer. Notice the sharp contrast between the plateau and the sea along the edge of the continent.",
      "Because over most of the continent the sun never sets in summer and never rises in winter, the daily cycle that shapes other regions is almost absent here. Expect slow changes in the forecast rather than daily swings. Data is updated four times a day, with 48 hours of forecast.",
    ],
    menuLabel: "Antarctica", ogImage: "/og/antarctica-temperature-map.jpg", ogAlt: "Antarctica temperature seen from above the South Pole",
    related: ["temperature-map", "arctic-temperature-map", "pressure-map"],
  },
  {
    slug: "arctic-temperature-map", kind: "region", layer: "temp", windForced: false,
    view: { lon: 0, lat: 89, d: 2.2 },
    title: "Arctic Temperature Map: North Pole Forecast on a 3D Globe",
    description: "Arctic temperature map on a 3D globe: 2 m air temperature around the North Pole and Greenland with a 48-hour forecast from NOAA GFS.",
    h1: "Arctic temperature map",
    summary: "The globe looks straight down on the North Pole. Cold air pools over Greenland and the frozen ocean, while the edges of the Arctic Ocean and northern Siberia show how fast conditions change.",
    body: [
      "This view looks down at the North Pole and shows the air temperature at two metres above the surface, in degrees Celsius, from the NOAA GFS model. Unlike Antarctica, the Arctic is an ocean covered in sea ice and surrounded by land.",
      "Because the ice sits on water, the air above it is not as cold as on the southern plateau. In winter the coldest areas lie over Siberia, northern Canada and the high ice sheet of Greenland, where values drop well below minus 40 degrees. Over open water near the ice edge, the air is much warmer.",
      "Follow the forecast for sudden changes. When a strong low-pressure system pushes into the Arctic from the Atlantic or the Pacific, a surge of mild air can raise temperatures by tens of degrees in a day or two, and the map shows it as a patch of lighter colour. Cold air can also spill south from the pole into mid-latitudes.",
      "Summer brings long days with constant sunlight and temperatures close to freezing over the ocean. The grid is 0.25 degrees, and each of the four daily runs covers 48 hours in 3-hour steps.",
    ],
    menuLabel: "Arctic", ogImage: "/og/arctic-temperature-map.jpg", ogAlt: "Arctic temperature seen from above the North Pole",
    related: ["temperature-map", "antarctica-temperature-map", "pressure-map", "snow-map", "north-pole-temperature"],
  },
  {
    slug: "north-pole-temperature", kind: "region", layer: "temp", windForced: false,
    view: { lon: 0, lat: 89, d: 1.6 },
    title: "North Pole Temperature Right Now: Live Map on a 3D Globe",
    description: "North Pole temperature right now on a 3D globe: live 2 m air temperature at 90°N over the Arctic sea ice, with a 48-hour forecast from NOAA GFS.",
    h1: "North Pole temperature right now",
    summary: "The globe looks down on the top of the world, and the live value at 90°N appears below and on the globe, from the latest NOAA GFS run. Move the slider to see how it changes over the next two days.",
    body: [
      "The geographic North Pole lies in the middle of the Arctic Ocean, on drifting sea ice a few metres thick with more than 4,000 metres of water beneath it. There is no land and no permanent weather station, so the value shown here is the estimate of the NOAA GFS model for the air two metres above the ice.",
      "It is far less cold than the South Pole. The ice floats on an ocean that stays just below zero underneath, and that water gives off heat through cracks and thin ice. The South Pole, by contrast, stands on an ice sheet about 2,800 metres high. In winter the North Pole typically sits around minus 30 to minus 35 degrees, against about minus 60 at the South Pole, and in summer it hovers near freezing.",
      "Winter also brings sudden thaws. When a deep storm over the North Atlantic pushes mild, moist air north, the temperature at the pole can jump by 30 degrees or more in a day or two and has come close to zero even in the middle of winter. On the globe such a surge appears as a tongue of lighter colour reaching up from the Atlantic side.",
      "From late September until around the March equinox the sun stays below the horizon, so there is no daily cycle and the value changes only when air masses move. Around Christmas, when many people wonder how cold it is up there, the pole is deep in this polar night. The forecast is renewed four times a day, with 48 hours ahead in 3-hour steps.",
    ],
    pin: { lon: 0, lat: 90, name: "North Pole" },
    menuLabel: "North Pole now", ogImage: "/og/north-pole-temperature.jpg", ogAlt: "Temperature at the North Pole seen from above on a 3D globe",
    related: ["arctic-temperature-map", "antarctica-temperature-map", "snow-map"],
  },
  {
    slug: "amazon-rainfall-map", kind: "region", layer: "rain", windForced: false,
    view: { lon: -60, lat: -5, d: 1.8 },
    title: "Amazon Rainfall Map: Precipitation Forecast on a 3D Globe",
    description: "Amazon rainfall map on a 3D globe: precipitation rate in mm/h over the Amazon basin, with a 48-hour forecast from NOAA GFS. See storms build and move.",
    h1: "Amazon rainfall map",
    summary: "The globe is centred on the Amazon basin. Look for bright cells of heavy rain that grow in the afternoon, and for the broad band of showers that shifts north and south with the seasons.",
    body: [
      "The Amazon basin holds the largest rainforest on Earth and receives more than two metres of rain in a typical year. This view shows the precipitation rate in millimetres per hour from the NOAA GFS model, on a grid of 0.25 degrees.",
      "Most of the rain falls from towering convective storms. On the map they appear as bright, scattered cells that build in the early afternoon, when the ground is hottest, and fade in the evening. Move the slider through a full day to see that cycle repeat.",
      "Over longer periods, look at the broad band of cloud and showers called the Intertropical Convergence Zone. It lies near the equator and moves slightly north and south through the year, which gives the basin its wetter and drier seasons. In the Andes, to the west, air forced upward by the mountains produces some of the heaviest rain.",
      "The forest also makes its own rain: trees release water vapour that feeds later storms downwind. The forecast shows 48 hours in 3-hour steps, renewed four times a day.",
    ],
    menuLabel: "Amazon rainfall", ogImage: "/og/amazon-rainfall-map.jpg", ogAlt: "Rainfall over the Amazon basin on a 3D globe",
    related: ["rain-map", "cloud-map", "humidity-map", "amazon-deforestation-map"],
  },
  {
    slug: "snow-map", kind: "layer", layer: "snowfall", windForced: false, view: null,
    title: "World Snow Map: Snowfall and Depth on a 3D Globe",
    description: "World snow map on a 3D globe: forecast snowfall in cm and snow depth on the ground, with a 48-hour forecast from NOAA GFS. See where snow is coming.",
    h1: "World snow map: snowfall and snow depth",
    summary: "Forecast snowfall in centimetres, added up from the start of the model run, or the depth of snow already on the ground. Switch between the two with the Snowfall | Depth control next to the legend.",
    body: [
      "The Snow layer has two modes, chosen with the Snowfall | Depth switch beside the legend. Snowfall is the default. It shows how many centimetres of fresh snow the model expects to fall, added up from the hour of the model run, which the legend gives as \"since\" followed by that time. It grows as you move the slider forward.",
      "The snowfall figure is derived from the forecast precipitation. When the model says precipitation falls as snow, one millimetre of water is counted as about one centimetre of snow, a 10:1 ratio. Real snow can be drier or wetter than that, so treat the numbers as a good guide to where and how much, not an exact measure.",
      "Depth mode shows the snow lying on the ground, in centimetres and then metres. Look for the permanent white of Greenland and Antarctica, the winter blanket spreading over Siberia, northern Canada and Scandinavia, and the high ranges such as the Alps, the Rockies, the Himalaya and the Andes. The model only tracks the snow on top, so Greenland and Antarctica show one to three metres, not the kilometres of ice beneath.",
      "The data comes from NOAA GFS on a 0.25 degree grid, about 28 kilometres, with four runs a day and a 48-hour forecast in 3-hour steps. Mountains are smoothed at this resolution, so values at a given village or ski resort can differ from the map.",
    ],
    menuLabel: "Snow", ogImage: "/og/snow-map.jpg", ogAlt: "Snowfall forecast over the northern hemisphere on a 3D globe",
    related: ["alps-snow-forecast", "rocky-mountains-snow-forecast", "japan-snow-forecast", "temperature-map"],
  },
  {
    slug: "alps-snow-forecast", kind: "region", layer: "snowfall", windForced: false,
    view: { lon: 10, lat: 46, d: 1.3 },
    title: "Alps Snow Forecast: Snowfall Map on a 3D Globe",
    description: "Alps snow forecast on a 3D globe: expected snowfall in cm and snow depth across the Alps, with a 48-hour forecast from NOAA GFS.",
    h1: "Alps snow forecast map",
    summary: "The globe is centred on the Alps. Snowfall mode adds up the fresh snow expected since the model run; Depth mode shows the snow already lying on the ranges of France, Switzerland, Italy and Austria.",
    body: [
      "This view is centred on the Alps, the arc of mountains that crosses France, Switzerland, Italy, Austria and Slovenia. Snowfall mode, the default, shows the centimetres of new snow the NOAA GFS model expects, added up since the hour of the run shown in the legend. Move the slider forward and the totals grow.",
      "Snowfall is computed from forecast precipitation with a 10:1 ratio: one millimetre of water counts as about one centimetre of snow. Depth mode, on the Snowfall | Depth switch, shows the snow already on the ground instead, which reflects weeks of past storms, not just the next two days.",
      "Look for the moist flow that brings heavy snow. A front from the Atlantic or a cold pool dropping in from the north often loads the northern side of the range first, while a southerly flow can favour the southern slopes. Compare with the Temperature layer to see whether precipitation falls as snow or rain.",
      "At 0.25 degrees, about 28 kilometres, the model smooths the Alps into a gentle swell. Valleys and summits are blended together, so the map gives the broad picture, and values at an individual resort can be quite different. It is not a substitute for local mountain forecasts.",
    ],
    menuLabel: "Alps snow", ogImage: "/og/alps-snow-forecast.jpg", ogAlt: "Snowfall forecast over the Alps on a 3D globe",
    related: ["snow-map", "rocky-mountains-snow-forecast", "japan-snow-forecast", "europe-heatwave-map", "pyrenees-snow-forecast"],
  },
  {
    slug: "rocky-mountains-snow-forecast", kind: "region", layer: "snowfall", windForced: false,
    view: { lon: -108, lat: 41, d: 1.55 },
    title: "Rocky Mountains Snow Forecast: Snowfall on a 3D Globe",
    description: "Rocky Mountains snow forecast on a 3D globe: expected snowfall in cm and snow depth over the Rockies, with a 48-hour forecast from NOAA GFS.",
    h1: "Rocky Mountains snow forecast map",
    summary: "The globe is centred on the Rockies. Snowfall mode shows the new snow expected since the model run, Depth mode the snow already on the ground from Colorado to the Canadian ranges.",
    body: [
      "This view is centred on the Rocky Mountains, the long spine of North America that runs from New Mexico through Colorado, Wyoming and Montana into Alberta and British Columbia. Snowfall, the default mode, adds up the fresh snow the model expects since the run hour given in the legend.",
      "The totals use a simple rule: one millimetre of forecast water counts as about one centimetre of snow, a 10:1 ratio. The Snowfall | Depth switch next to the legend lets you change to Depth, which shows the snow already lying on the ground, in centimetres and then metres.",
      "Winter storms usually arrive from the Pacific, lose much of their moisture on the coastal ranges and then drop snow again on the Rockies. Watch the slider to see a storm cross the region, and check where the snow sits compared with the Temperature layer. Cold air from Canada can turn the same storm from rain to snow.",
      "The data is NOAA GFS at 0.25 degrees, about 28 kilometres, updated four times a day. At that scale the sharp peaks and deep valleys of the Rockies are smoothed, so snow amounts at a particular resort or pass can be quite different from the map.",
    ],
    menuLabel: "Rockies snow", ogImage: "/og/rocky-mountains-snow-forecast.jpg", ogAlt: "Snowfall forecast over the Rocky Mountains on a 3D globe",
    related: ["snow-map", "alps-snow-forecast", "japan-snow-forecast", "temperature-map"],
  },
  {
    slug: "japan-snow-forecast", kind: "region", layer: "snowfall", windForced: false,
    view: { lon: 140, lat: 41, d: 1.55 },
    title: "Japan Snow Forecast: Snowfall Map on a 3D Globe",
    description: "Japan snow forecast on a 3D globe: expected snowfall in cm and snow depth over Honshu and Hokkaido, with a 48-hour forecast from NOAA GFS.",
    h1: "Japan snow forecast map",
    summary: "The globe is centred on northern Japan. Snowfall mode shows the new snow expected since the model run along the Sea of Japan coast and Hokkaido; Depth mode shows what is already on the ground.",
    body: [
      "This view is centred on northern Japan, from the mountains of Honshu to the island of Hokkaido. Snowfall, the default mode, adds up the centimetres of new snow the NOAA GFS model expects, counted from the run hour shown in the legend. Use the slider to watch the totals grow.",
      "Snowfall is derived from forecast precipitation with a 10:1 ratio, so one millimetre of water counts as about one centimetre of snow. Choose Depth with the Snowfall | Depth switch to see the snow lying on the ground, which also shows the snow of past weeks.",
      "Winter here follows a classic pattern. Cold air flows from Siberia across the warmer Sea of Japan, picks up moisture, and drops it as snow when it meets the mountains. The result is a band of heavy snow on the Sea of Japan side, while the Pacific side stays much drier. Look for it as a stripe of strong colour along the coast.",
      "The model grid is 0.25 degrees, about 28 kilometres, so the narrow mountain chains of Japan are smoothed and local amounts at a resort can be different from the map. Four new runs arrive each day, each covering 48 hours in 3-hour steps.",
    ],
    menuLabel: "Japan snow", ogImage: "/og/japan-snow-forecast.jpg", ogAlt: "Snowfall forecast over Japan on a 3D globe",
    related: ["snow-map", "alps-snow-forecast", "rocky-mountains-snow-forecast", "pacific-typhoon-map"],
  },
  {
    slug: "scandinavia-snow-forecast", kind: "region", layer: "snowfall", windForced: false,
    view: { lon: 16, lat: 63, d: 1.5 },
    title: "Scandinavia Snow Forecast: Snowfall Map on a 3D Globe",
    description: "Scandinavia snow forecast on a 3D globe: expected snowfall in cm and snow depth over Norway, Sweden and Finland, with a 48-hour forecast from NOAA GFS.",
    h1: "Scandinavia snow forecast map",
    summary: "The globe is centred on Norway, Sweden and Finland. Snowfall mode adds up the new snow expected since the model run, often heaviest on the Norwegian mountains; Depth mode shows the cover that lasts for months in the north.",
    body: [
      "This view covers Scandinavia, from the Norwegian coast across the Scandinavian Mountains to Sweden, Finland and the Baltic Sea. In Snowfall mode, the default, the colours give the centimetres of fresh snow the NOAA GFS model expects, counted from the run hour printed in the legend, and they build up as the slider moves on. Set the Snowfall | Depth control to Depth to see the snow already lying on the ground.",
      "The mountains decide where most of the snow falls. Moist westerly winds from the Atlantic, kept relatively mild by the North Atlantic Current, run into the Norwegian side of the range and unload on the high ground, while the coast itself often gets rain. Once the air has crossed the crest it is drier, so Sweden and Finland usually see lighter falls from the same storm.",
      "Cold spells bring a different picture. When frigid air flows over the open water of the Baltic Sea or the Gulf of Bothnia, it picks up moisture and forms bands of sea-effect snow that can dump heavy local amounts on the Swedish and Finnish coasts. Look for narrow stripes of strong colour on the downwind shore.",
      "In the far north the season is long: snow can arrive in October and stay into May, and Depth mode shows the cover that builds up through the polar night. Snowfall is converted from forecast precipitation at about one centimetre per millimetre of water. On a 0.25 degree grid, about 28 kilometres, fjords and narrow valleys are smoothed out, so amounts at one place can differ from the map.",
    ],
    menuLabel: "Scandinavia snow", ogImage: "/og/scandinavia-snow-forecast.jpg", ogAlt: "Snowfall forecast over Scandinavia on a 3D globe",
    related: ["snow-map", "alps-snow-forecast", "europe-temperature-map"],
  },
  {
    slug: "himalaya-snow-forecast", kind: "region", layer: "snowfall", windForced: false,
    view: { lon: 84, lat: 30, d: 1.6 },
    title: "Himalaya Snow Forecast: Snowfall Map on a 3D Globe",
    description: "Himalaya snow forecast on a 3D globe: expected snowfall in cm and snow depth over the Himalaya and Karakoram, with a 48-hour forecast from NOAA GFS.",
    h1: "Himalaya snow forecast map",
    summary: "The globe is centred on the Himalaya and the Tibetan Plateau. Snowfall mode adds up the fresh snow expected since the model run; Depth mode shows the snow lying on the ranges from Kashmir to Bhutan.",
    body: [
      "This view looks at the Himalaya, the highest mountains on Earth, with the Karakoram to the north-west and the Tibetan Plateau behind them. Snowfall, the default mode, shows the centimetres of new snow the NOAA GFS model expects since the run hour given in the legend. The Snowfall | Depth switch beside the legend changes to Depth, the snow already on the ground.",
      "The seasons here do not follow the European pattern. Much of the central and eastern Himalaya is driest in winter, under cold, stable air from Central Asia. Most of its precipitation comes with the summer monsoon, from June to September, when rain on the lower slopes turns to snow at high altitude. A summer snowfall map over Nepal or Sikkim can therefore show more colour than a winter one.",
      "The western end works differently. In winter, low-pressure systems moving east from the Mediterranean and the Middle East, known as western disturbances, bring the main snowfalls to the Karakoram, Kashmir, Ladakh and Himachal Pradesh. Use the slider to follow a band of snow advancing from Afghanistan towards the western ranges.",
      "Treat the numbers with care. On a 0.25 degree grid, about 28 kilometres, peaks above 8,000 metres and valleys thousands of metres lower are averaged into one smooth surface, so the model never sees the real height of the range. Totals use a 10:1 ratio, one millimetre of water for about one centimetre of snow, and they describe broad patterns, not conditions on a given pass or summit.",
    ],
    menuLabel: "Himalaya snow", ogImage: "/og/himalaya-snow-forecast.jpg", ogAlt: "Snowfall forecast over the Himalaya on a 3D globe",
    related: ["snow-map", "japan-snow-forecast", "india-air-quality-map"],
  },
  {
    slug: "pyrenees-snow-forecast", kind: "region", layer: "snowfall", windForced: false,
    view: { lon: 0.5, lat: 42.7, d: 1.3 },
    title: "Pyrenees Snow Forecast: Snowfall Map on a 3D Globe",
    description: "Pyrenees snow forecast on a 3D globe: expected snowfall in cm and snow depth across France, Spain and Andorra, with a 48-hour forecast from NOAA GFS.",
    h1: "Pyrenees snow forecast map",
    summary: "The globe is centred on the Pyrenees between France and Spain. Snowfall mode adds up the new snow expected since the model run, Depth mode shows what already lies on the range; check which side each storm favours.",
    body: [
      "This view is centred on the Pyrenees, the range of some 430 kilometres that separates France from Spain, with Andorra in its eastern half. The default Snowfall mode adds up the fresh snow the NOAA GFS model expects, in centimetres since the run hour shown in the legend. Pick Depth on the Snowfall | Depth switch to see the snow left on the ground by earlier storms.",
      "Which side gets the snow depends on where the wind comes from. A north-westerly flow off the Atlantic usually loads the French side and the western and central massifs, while the Spanish slopes stay drier in their shelter. The reverse happens with an easterly return flow from the Mediterranean, well known in Catalonia and Roussillon: it can bring heavy snow to the eastern Pyrenees, Andorra and the Catalan side while the French slopes further west see little.",
      "On the map, compare the colour on each side of the crest as a storm passes, and check whether the heaviest snow sits towards the Atlantic end or the Mediterranean end. The Temperature layer helps too: the range lies far enough south that rain often falls in the valleys while the summits turn white.",
      "The Pyrenees are a narrow chain, and on a 0.25 degree grid, about 28 kilometres, the model has only a few cells across them. Valleys, crest and both slopes are blended together, so amounts at a given resort can be very different. Snowfall is derived from forecast precipitation with a 10:1 ratio, one millimetre of water for about one centimetre of snow.",
    ],
    menuLabel: "Pyrenees snow", ogImage: "/og/pyrenees-snow-forecast.jpg", ogAlt: "Snowfall forecast over the Pyrenees on a 3D globe",
    related: ["snow-map", "alps-snow-forecast", "europe-temperature-map"],
  },
  {
    slug: "deforestation-map", kind: "layer", layer: "forest", windForced: false, view: null,
    title: "World Forest Loss Map: Deforestation 2001-2024 on a 3D Globe",
    description: "World forest loss map on a 3D globe: tree cover in 2000 and the year each forest was lost, 2001 to 2024, from the University of Maryland Global Forest Change.",
    h1: "World forest loss map: tree cover and year of loss, 2001-2024",
    summary: "Green shows tree canopy cover in 2000, darker where the forest is denser. Yellow to bright red marks forest lost since then, from 2001 (yellow) to 2024 (red). Zoom in to see individual clearings.",
    body: [
      "The Forest layer shows two things at once. Green is tree canopy cover in the year 2000, counted only where trees covered more than 30 percent of the ground, and it gets darker where the forest is denser. Yellow to bright red marks places where that tree cover was later removed, coloured by the year of loss: yellow for 2001, through orange, to bright red for 2024.",
      "From far away the map shows the big picture. Losses appear in proportion to the area lost, so large cleared regions stand out as warm colours inside the green. Zoom in and the pattern resolves into individual clearings, down to about 150 metres per pixel in the tropics and about 300 metres elsewhere. Because the layer is a map of the past, there is no weather timeline here: the slider is hidden, and you can move the camera freely.",
      "A loss here means that tree cover was removed, not necessarily that the forest became farmland for good. Logging, fires, storms and the harvest of tree plantations all count, and forests in many regions grow back. The map does not show regrowth, so a red area may carry young trees today. Read it as a record of where and when tree cover disappeared, not as a count of permanent deforestation.",
      "The data is Global Forest Change 2000-2024 (version 1.12) by Hansen and colleagues at the University of Maryland, with Google, USGS and NASA, released under a CC BY 4.0 licence. It is derived from Landsat satellite images at 30-metre resolution; a few small areas use the 2023 release. For the regions with the most visible change, try the Amazon, Borneo and Sumatra, or the Congo Basin views.",
    ],
    menuLabel: "Forest", ogImage: "/og/deforestation-map.jpg", ogAlt: "Forest cover and forest loss from 2001 to 2024 on a 3D globe",
    related: ["amazon-deforestation-map", "borneo-deforestation-map", "congo-basin-deforestation-map", "snow-map"],
  },
  {
    slug: "amazon-deforestation-map", kind: "region", layer: "forest", windForced: false,
    view: { lon: -60, lat: -8, d: 1.6 },
    title: "Amazon Deforestation Map: Forest Loss 2001-2024",
    description: "Amazon deforestation map on a 3D globe: tree cover in 2000 and year of forest loss, 2001 to 2024, across Brazil, Bolivia and Peru, from Global Forest Change.",
    h1: "Amazon deforestation map: forest loss 2001-2024",
    summary: "The globe is centred on the southern Amazon. Green is tree cover in 2000; yellow to red is the year of loss, 2001 to 2024. Look for the fishbone road patterns in Rondonia and the band of loss along the southern edge of the forest.",
    body: [
      "This view is centred on the southern Amazon basin, home to the largest tropical forest on Earth. Green is tree canopy cover in the year 2000, darker where the forest is denser. Yellow to bright red marks forest lost since then, by year, from 2001 in yellow to 2024 in red.",
      "Two patterns stand out. In the state of Rondonia, clearings spread along side roads that branch off a main road, which gives the well-known fishbone pattern. Further east, in Para and Mato Grosso, a broad band of loss follows the southern and eastern edge of the forest, often called the arc of deforestation. Zoom in to see individual clearings, down to about 150 metres per pixel.",
      "A loss on this map means that tree cover was removed. Clearing for pasture and crops is a major cause, but logging, fire and storms also count, and the map does not show regrowth. Treat it as a record of where tree cover disappeared and when, not as a verdict on what the land became afterwards.",
      "Source for the Amazon view: Global Forest Change 2000-2024 (version 1.12) by Hansen and colleagues at the University of Maryland, with Google, USGS and NASA, under a CC BY 4.0 licence, based on Landsat images at 30-metre resolution. This layer has no weather timeline, and the camera can be moved freely.",
    ],
    menuLabel: "Amazon forest", ogImage: "/og/amazon-deforestation-map.jpg", ogAlt: "Forest loss in the southern Amazon, 2001 to 2024, on a 3D globe",
    related: ["deforestation-map", "amazon-rainfall-map", "borneo-deforestation-map", "congo-basin-deforestation-map"],
  },
  {
    slug: "borneo-deforestation-map", kind: "region", layer: "forest", windForced: false,
    view: { lon: 107.5, lat: -0.5, d: 1.55 },
    title: "Borneo and Sumatra Deforestation Map: Forest Loss 2001-2024",
    description: "Borneo and Sumatra deforestation map on a 3D globe: tree cover in 2000 and year of forest loss, 2001 to 2024, from University of Maryland Global Forest Change.",
    h1: "Borneo and Sumatra deforestation map: forest loss 2001-2024",
    summary: "The globe shows Borneo, with Sumatra to the west. Green is tree cover in 2000; yellow to red is the year of loss, 2001 to 2024. Look for large rectangular clearings and for losses on lowland peat forests.",
    body: [
      "This view shows Borneo, the third-largest island in the world, with Sumatra on its western side. Green is tree canopy cover in the year 2000, darker where the forest is denser. Yellow to bright red marks forest lost since then, by year, from 2001 in yellow to 2024 in red.",
      "Much of the loss here is in the lowlands, where forest was cleared for plantations of oil palm and for wood pulp. Plantations often appear as large, regular blocks that look quite different from the irregular clearings of small farms. Many of these lowland forests grow on peat, and peat forests are also affected by drainage and fire. Zoom in to see individual clearings, down to about 150 metres per pixel.",
      "A loss on this map means that tree cover was removed. Logging, fire and the harvest of tree plantations all count, and a harvested pulp plantation may be replanted. The map does not show regrowth, so it records where and when tree cover disappeared, not what grew there afterwards.",
      "Source for the Borneo and Sumatra view: Global Forest Change 2000-2024 (version 1.12) by Hansen and colleagues at the University of Maryland, with Google, USGS and NASA, under a CC BY 4.0 licence, based on Landsat images at 30-metre resolution. The weather timeline is hidden here, and you can move the camera freely.",
    ],
    menuLabel: "Borneo forest", ogImage: "/og/borneo-deforestation-map.jpg", ogAlt: "Forest loss in Borneo and Sumatra, 2001 to 2024, on a 3D globe",
    related: ["deforestation-map", "amazon-deforestation-map", "congo-basin-deforestation-map", "pacific-typhoon-map"],
  },
  {
    slug: "congo-basin-deforestation-map", kind: "region", layer: "forest", windForced: false,
    view: { lon: 22, lat: -1, d: 1.5 },
    title: "Congo Basin Deforestation Map: Forest Loss 2001-2024",
    description: "Congo Basin deforestation map on a 3D globe: tree cover in 2000 and the year of forest loss, 2001 to 2024, from the University of Maryland Global Forest Change.",
    h1: "Congo Basin deforestation map: forest loss 2001-2024",
    summary: "The globe is centred on the Congo Basin. Green is tree cover in 2000; yellow to red is the year of loss, 2001 to 2024. Look for small clearings strung along roads and rivers.",
    body: [
      "This view is centred on the Congo Basin, which holds the second-largest tropical forest in the world after the Amazon. Green is tree canopy cover in the year 2000, darker where the forest is denser. Yellow to bright red marks forest lost since then, by year, from 2001 in yellow to 2024 in red.",
      "Most of the basin is still green. The losses that do show are mostly small and scattered: clearings made by small-scale farmers, which follow roads, rivers and villages and spread out from them. At a distance they look like a fine dusting of colour, and the pattern only becomes clear when you zoom in, down to about 150 metres per pixel.",
      "A loss on this map means that tree cover was removed. Clearing for fields, logging, fire and storms all count, and fields left fallow can regrow, which the map does not show. It records where and when tree cover disappeared, not what happened to the land afterwards.",
      "Source for the Congo Basin view: Global Forest Change 2000-2024 (version 1.12) by Hansen and colleagues at the University of Maryland, with Google, USGS and NASA, under a CC BY 4.0 licence, based on Landsat images at 30-metre resolution. There is no timeline on this layer, and the camera is free to move.",
    ],
    menuLabel: "Congo forest", ogImage: "/og/congo-basin-deforestation-map.jpg", ogAlt: "Forest loss in the Congo Basin, 2001 to 2024, on a 3D globe",
    related: ["deforestation-map", "amazon-deforestation-map", "borneo-deforestation-map", "sahara-dust-forecast"],
  },
];
