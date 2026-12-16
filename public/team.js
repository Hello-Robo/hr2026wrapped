// Public roster for the wheel, globe, and wish list. Wrapped content is loaded by the server.
// "hidden": true keeps someone off all of them.
const roster = [
  {
    "id": "daria",
    "name": "Daria",
    "portrait": "daria.webp",
    "city": "Valencia",
    "country": "Spain",
    "lat": 39.47,
    "lon": -0.376,
    "timeZone": "Europe/Madrid"
  },
  {
    "id": "hanna",
    "name": "Hanna",
    "portrait": "hanna.webp",
    "city": "Moscow",
    "country": "Russia",
    "lat": 55.756,
    "lon": 37.617,
    "timeZone": "Europe/Moscow"
  },
  {
    "id": "olya",
    "name": "Olya",
    "portrait": "olya.webp",
    "city": "Zurich",
    "country": "Switzerland",
    "lat": 47.377,
    "lon": 8.542,
    "timeZone": "Europe/Zurich"
  },
  {
    "id": "alex",
    "name": "Alex",
    "portrait": "alex.webp",
    "city": "Tbilisi",
    "country": "Georgia",
    "lat": 41.715,
    "lon": 44.827,
    "timeZone": "Asia/Tbilisi"
  },
  {
    "id": "lily",
    "name": "Lily",
    "portrait": "lily.webp",
    "city": "Nice",
    "country": "France",
    "lat": 43.71,
    "lon": 7.262,
    "timeZone": "Europe/Paris"
  },
  {
    "id": "shak",
    "name": "Shak",
    "portrait": "shak.webp",
    "city": "New York",
    "country": "United States",
    "lat": 40.6738,
    "lon": -73.9897,
    "timeZone": "America/New_York"
  },
  {
    "id": "jessica",
    "hidden": true,
    "name": "Jessica",
    "portrait": "jessica.webp",
    "city": "Los Angeles",
    "country": "United States",
    "lat": 34.052,
    "lon": -118.244,
    "timeZone": "America/Los_Angeles"
  },
  {
    "id": "vlad",
    "name": "Vlad",
    "portrait": "vlad.webp",
    "city": "New York",
    "country": "United States",
    "lat": 40.6204,
    "lon": -73.96,
    "timeZone": "America/New_York"
  }
];

export const people = roster.filter(person => !person.hidden);
