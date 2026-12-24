# Contributing to ENGINEERED CITY

Thank you for contributing to ENGINEERED CITY.

## Core Engineering Principles

1. **Digital City Model first.** All generators, simulations, visualizers, and exporters must read and write the canonical Digital City Model (`schemas/city-model.schema.json`, `apps/web/src/lib/city-model/types.ts`, `services/api/app/models/city_model.py`).
2. **Honest provenance.** Never invent missing real-world data or present synthetic/simulated values as verified observations. Always tag objects with `Existing`, `Proposed`, `Synthetic`, `Derived`, or `Imported`.
3. **Working controls only.** Do not add dead buttons, decorative charts, or fake AI/database states.
4. **Separate waste quantities.** Keep waste generation, collection, sorting (MRF), composting/biomethanation, recycling, waste-to-energy, and residual landfill disposal distinct. Never conflate facility design capacity with actual throughput.
5. **No unverified integration claims.** Document API availability, terms, pricing, and licensing in `docs/architecture/INTEGRATION_MATRIX.md` before writing an integration adapter.

## Local Workflow

1. Fork or branch from `main` using a descriptive branch name (e.g., `feat/osm-drainage-layer`).
2. Run lint, typecheck, unit tests, and build in `apps/web`:
   ```bash
   cd apps/web
   npm ci
   npm run lint
   npm run typecheck
   npm test
   npm run build
   ```
3. Run Python backend tests in `services/api`:
   ```bash
   cd services/api
   pip install -r requirements.txt
   pytest
   ```
4. Never commit `.env`, `.env.local`, API keys, tokens, database dumps, or large geospatial binaries.
5. Open a pull request against `main` describing changed files, tests run, provenance implications, and known limitations.
