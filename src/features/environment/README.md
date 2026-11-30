# environment

Implemented: types.ts defines source/time/nullable values; regions.ts contains explicit region choices; service.ts fetches and validates Open-Meteo weather and air quality model data; reader.ts handles request lifetimes; EnvironmentPanel.tsx displays selection, values and errors on Home.

No default location, GPS permission, Mock fallback, score calculation, DB writes or historical record linkage. Source attribution distinguishes model forecasts from sensor observations. See docs/architecture/environment-implementation.md and tests/environment.test.ts. The old shared EnvironmentCard remains a separate Mock preview on Record; it is not used on Home.
