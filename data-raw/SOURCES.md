# Data sources

Retrieved 27 November 2026. Second Beat bundles public extracts so the site runs with no API keys.

## New York City Automated External Defibrillator (AED) Inventory

- Publisher: NYC Department of Health and Mental Hygiene (DOHMH)
- Maintained by: NYC REMSCO, under New York State Public Health Law § 3000-b (Public Access Defibrillation), supplemented with NYC Department of Education school AED locations
- Published under: New York City Local Law 91 of 2023
- NYC Open Data: https://data.cityofnewyork.us/Health/New-York-City-Automated-External-Defibrillator-AED/2er2-jqsx
- Dataset ID: `2er2-jqsx`
- File: `aeds.csv` (export of all rows)
- Rows last updated (publisher metadata `rowsUpdatedAt`): 15 July 2026, 9:05 a.m. America/New_York

This is a registry extract, not a live cabinet-status feed. Some public AEDs (including many in MTA stations) may be missing. Always confirm on-site signage.

## Borough Boundaries

- NYC Open Data: https://data.cityofnewyork.us/City-Government/Borough-Boundaries/gthc-hcne
- Dataset ID: `gthc-hcne` (water areas excluded)
- File: `boroughs.geojson`
- Used only as a stylized base map; coordinates of AED sites come from the inventory itself

## ZIP code centroids

- U.S. Census Bureau, 2020 Gazetteer Files, ZCTA national file
- https://www2.census.gov/geo/docs/maps-data/data/gazetteer/2020_Gazetteer/2020_Gaz_zcta_national.zip
- File: `zcta-centroids.tsv` (filtered to the New York City area and inventory ZIP codes)
- Inventory ZIP codes that are not 2020 ZCTAs (unique office ZIPs, typographical values) use the median coordinate of registered cabinets in that ZIP when a centroid is required

## Public guidance cited in the app (not copied as a dataset)

- American Heart Association, “What is CPR?” and Hands-Only CPR public guidance: https://cpr.heart.org/en/resources/what-is-cpr
- American Heart Association, 2025 Heart Disease and Stroke Statistics / CPR fact materials (about 350,000 U.S. out-of-hospital cardiac arrests a year; about 90% die; immediate CPR can double or triple survival; roughly 4 in 10 receive bystander CPR)
- AHA public adult Hands-Only steps: call 9-1-1 (or send someone), then push hard and fast in the center of the chest at 100–120 compressions per minute, at least 2 inches deep for an average adult, with full recoil and as few interruptions as possible
- New York State Education Law § 917 and Public Health Law §§ 3000-a and 3000-b (school AED requirements; Good Samaritan / PAD framework) — linked, not legal advice

Run `npm run data` to rebuild `public/data/` from these files.
