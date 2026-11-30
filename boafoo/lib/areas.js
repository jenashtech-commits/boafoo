// Popular areas with approximate centre points (good enough for a 5km search).
// Add more any time: { name, lat, lng }.
export const AREAS = [
  { name: 'Accra Central', lat: 5.5502, lng: -0.2174 }, { name: 'Osu', lat: 5.5558, lng: -0.1822 },
  { name: 'Cantonments', lat: 5.5750, lng: -0.1750 }, { name: 'Labone', lat: 5.5700, lng: -0.1700 },
  { name: 'Airport Residential', lat: 5.6020, lng: -0.1750 }, { name: 'Dzorwulu', lat: 5.6100, lng: -0.1960 },
  { name: 'East Legon', lat: 5.6358, lng: -0.1590 }, { name: 'Legon', lat: 5.6502, lng: -0.1870 },
  { name: 'Madina', lat: 5.6693, lng: -0.1659 }, { name: 'Adenta', lat: 5.7066, lng: -0.1580 },
  { name: 'Abokobi', lat: 5.7400, lng: -0.1600 }, { name: 'Haatso', lat: 5.6600, lng: -0.1900 },
  { name: 'Achimota', lat: 5.6130, lng: -0.2330 }, { name: 'Lapaz', lat: 5.6060, lng: -0.2500 },
  { name: 'Dansoman', lat: 5.5410, lng: -0.2610 }, { name: 'Weija', lat: 5.5600, lng: -0.3400 },
  { name: 'Kasoa', lat: 5.5340, lng: -0.4170 }, { name: 'Spintex', lat: 5.6360, lng: -0.1010 },
  { name: 'Teshie', lat: 5.5800, lng: -0.1050 }, { name: 'Nungua', lat: 5.6000, lng: -0.0700 },
  { name: 'Tema', lat: 5.6698, lng: 0.0166 }, { name: 'Ashaiman', lat: 5.6940, lng: -0.0330 },
  { name: 'Kumasi', lat: 6.6885, lng: -1.6244 }, { name: 'Takoradi', lat: 4.8982, lng: -1.7603 },
  { name: 'Cape Coast', lat: 5.1053, lng: -1.2466 }, { name: 'Koforidua', lat: 6.0941, lng: -0.2591 },
  { name: 'Ho', lat: 6.6008, lng: 0.4713 }, { name: 'Sunyani', lat: 7.3349, lng: -2.3123 },
  { name: 'Tamale', lat: 9.4075, lng: -0.8533 },
];
export const findArea = (name) => AREAS.find((a) => a.name === name);
