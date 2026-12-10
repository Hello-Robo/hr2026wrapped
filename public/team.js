// One entry per teammate. These optional fields feed their Wrapped page;
// leave a field out and the page shows "To be added" in its place.
//   joined:        "2024-11-20"  first day at Hello Robo (counts days of being Robo)
//   projects:      [{ "name": "…", "client": "…", "industry": "…" }]
//   year:          { "clients": [{ "name": "…", "note": "…" }], "industry": { "name": "…", "note": "…" },
//                    "superpower": { "name": "…", "note": "…" } }  section 04's cards
//   highlights:    ["Most meaningful work or achievement", …]
//   collaborators: ["hanna", "vlad", "olya"]  top 3 teammate ids, most frequent first;
//                  or { "id": "hanna", "note": "…" } to write the line about the two of you
//   emojis:        ["🚀", "☕", "🎉"]
//   archetype:     { "name": "Explorer", "description": "…", "image": "….webp", "crop": false, "art": [-72, 143, 643], "background": "….webp" }
//                  crop: false shows the whole square illustration; art: [left, top, size] places it
//                  in Figma pixels on the 524px-wide card instead; background replaces the still-life painting
//   closing:       "A personal closing note"
export const people = [
  {
    "id": "daria",
    "joined": "2024-12-02",
    "timeZone": "Europe/Madrid",
    "name": "Daria",
    "city": "Valencia",
    "country": "Spain",
    "lat": 39.47,
    "lon": -0.376,
    "portrait": "daria.webp"
  },
  {
    "id": "hanna",
    "joined": "2024-12-01",
    "timeZone": "Europe/Moscow",
    "name": "Hanna",
    "city": "Moscow",
    "country": "Russia",
    "lat": 55.756,
    "lon": 37.617,
    "portrait": "hanna.webp",
    "collaborators": [
      { "id": "shak", "note": "Through thick and thin. He helped you grow." },
      { "id": "olya", "note": "Was a major helping hand." },
      { "id": "lily", "note": "You supported each other through the year" }
    ],
    "emojis": ["🤯", "❤️‍🔥", "🔨"],
    "year": {
      "clients": [
        { "name": "Omni", "note": "Wow! This is cool" },
        { "name": "PubCo", "note": "You fought to make finance pretty" }
      ],
      "industry": { "name": "Robotics & Finance", "note": "Mixing money with robots, working on complex financial system and brand system for artificial machines." },
      "superpower": { "name": "Student expert", "note": "This year you were combining school and work without showing any lack in work quality. This makes you extra special!" }
    },
    "archetype": {
      "name": "Give me more!",
      "description": "One project, two project, school. You were always ready for more. Never backing up.",
      "image": "archetype-hanna.webp",
      "art": [-72, 143, 643],
      "background": "archetype-battle.webp"
    }
  },
  {
    "id": "olya",
    "joined": "2025-10-26",
    "timeZone": "Europe/Zurich",
    "name": "Olya",
    "city": "Zurich",
    "country": "Switzerland",
    "lat": 47.377,
    "lon": 8.542,
    "portrait": "olya.webp",
    "collaborators": [
      { "id": "shak", "note": "You two went hand in hand on all projects this year" },
      { "id": "vlad", "note": "You spent a lot of time building Geolava" },
      { "id": "daria", "note": "Helping each other in transition" }
    ],
    "emojis": ["😸", "📐", "🏗️"],
    "year": {
      "clients": [
        { "name": "Surfair", "note": "Creating complex systems for aviation of the world" },
        { "name": "Geolava", "note": "Building first AI capable design system and millions of other things" }
      ],
      "industry": { "name": "Geospatial", "note": "Looks like you loved working with maps or they loved working with you. This is the most common industry in your projects." },
      "superpower": { "name": "Design system master chief", "note": "You’re the go to and master of design systems, no one and I mean no one can work them like you do." }
    },
    "archetype": {
      "name": "Cat loving robot C-130",
      "description": "This year you’ve done outstanding work in design but the best part was having a cat by your side.",
      "image": "archetype-robot.webp",
      "background": "archetype-cats.webp"
    }
  },
  {
    "id": "alex",
    "timeZone": "Asia/Tbilisi",
    "name": "Alex",
    "city": "Tbilisi",
    "country": "Georgia",
    "lat": 41.715,
    "lon": 44.827,
    "portrait": "alex.webp"
  },
  {
    "id": "lily",
    "joined": "2026-01-20",
    "timeZone": "Europe/Paris",
    "name": "Lily",
    "city": "Nice",
    "country": "France",
    "lat": 43.71,
    "lon": 7.262,
    "portrait": "lily.webp",
    "collaborators": [
      { "id": "shak", "note": "You two went hand in hand on all projects this year" },
      { "id": "alex", "note": "Making projects move together" },
      { "id": "hanna", "note": "Got each others back on extra tasks" }
    ],
    "emojis": ["☀️", "🦢", "😌"],
    "year": {
      "clients": [
        { "name": "Persona AI", "note": "This humanoid can walk, you made it move." },
        { "name": "Transitive Robotics", "note": "You built brand for huge robotics system." }
      ],
      "industry": { "name": "Robotics", "note": "Bip boop bip bop. This year you made moves in robotics, from systems to humanoids you put your stamp on it." },
      "superpower": { "name": "Work in style", "note": "No matter how complex the project was you made it look elegant and beautiful." }
    },
    "archetype": {
      "name": "Art-Bot appreciator",
      "description": "You took your time, enjoyed southern french sun and got carried away by art. Brought that chill to work to share with others.",
      "image": "archetype-lily.webp",
      "crop": false
    }
  },
  {
    "id": "shak",
    "timeZone": "America/New_York",
    "name": "Shak",
    "city": "New York",
    "country": "United States",
    "lat": 40.713,
    "lon": -74.006,
    "portrait": "shak.webp"
  },
  {
    "id": "jessica",
    "timeZone": "America/Los_Angeles",
    "name": "Jessica",
    "city": "Los Angeles",
    "country": "United States",
    "lat": 34.052,
    "lon": -118.244,
    "portrait": "jessica.webp"
  },
  {
    "id": "vlad",
    "timeZone": "America/New_York",
    "name": "Vlad",
    "city": "New York",
    "country": "United States",
    "lat": 40.713,
    "lon": -74.006,
    "portrait": "vlad.webp"
  }
];
