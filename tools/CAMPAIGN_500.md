# Arrow Escape · Flight campaign

The shipped data is in 20 packs of 25 precomputed boards. Run `npm run levels:generate` on Node 24, then `npm run levels:validate`. The latter verifies all 500 level IDs, bounds, cardinal movement, full solves, stored difficulty, shape masks, lengths, geometric uniqueness across eight symmetries, and 20 random solves of each board. `npm run levels:contactsheet` renders a sample sheet using the game geometry.

Levels 1–5 are hand drawn. Level 12 adds four outside rails to the sixteen-arrow layout used for the gameplay design. Every chapter ends in a different silhouette. Shorter puzzles alternate with higher-density challenges. For procedural boards a valid candidate must contain at least one move along the canonical solution that opens two or more exits. It must also pass a minimum blocking-chain check and fit within the engine limits.

The deterministic seed includes the level ID and trial. Carving places arrows in reverse solution order. The composer varies lengths and space between paths, refines orientations and scores several candidates by their initial choices, chains, coverage and simultaneous unlocks. Solving takes place during development. The app loads compact JSON and keeps its collision checks local to the active board.

The files in mock/ and the earlier first-20 fixture are historical artwork and data from campaign 2. They do not define the shipping boards. The first-20 module still provides shared carving primitives.
