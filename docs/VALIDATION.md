# Verification and reproducibility

The tests verify data integrity, the implementation's own neural outputs and interaction. They do not establish equivalent live-fly behavior. The full test suite is designed for a modern Chromium environment; simulation speed depends on workload.

## Run the deterministic checks

```sh
node provenance/verify-data.cjs
node src/drolab-wholebrain/compare.cjs
node src/drolab-wholebrain/build.cjs
```

The first script checks the released inputs' SHA-256 hashes, cell count, CSR shape, signed weight magnitudes, and wing-cycle equality. The comparison loads the exact network, then runs for 300 ms with the same seeded background input schedule before and after zeroing the other 8,353 direct weights to the original target population in memory. It verifies that the downstream spike traces differ. The full matrix remains present in both passes and the released files never change.

Expected 300 ms counts from the original full-network experiment:

| Output type | Full network | Other 8,353 weights zeroed |
|---|---:|---:|
| DNp09 | 5 | 6 |
| DNa02 | 19 | 18 |
| DNp11 | 4 | 5 |
| DNp07 | 21 | 19 |
| DNp10 | 13 | 14 |
| DNb01 | 16 | 16 |

These counts show that additional input connections can affect the simulated cells, not the magnitude or direction of their causal influence in a biological fly. The counters in the UI count simulated synaptic events that reach these targets and participate in integration.

## Optional browser regression checks

Install the development dependency and a browser, then run the following from the repository root.

```sh
npm install
npx playwright install chromium
npm run build
npm run test:browser
npm run test:navigation
node src/drolab-wholebrain/check.cjs --touch
```

The test harness defaults to Playwright's Chromium; an installed Chrome channel may be selected with the `DROLAB_CHROME_CHANNEL` environment variable. It disables two additional autofill features, preserving normal Playwright feature defaults. No browser tooling is required for the offline demo itself.

- Autonomous flight check observes takeoff, altitude above 1.9 mm, subsequent landing, zero-background rest, GF response to looming, blockade and odor input. In one representative full-network run, the fly reached ~2 mm at ~164 ms simulated time, landed at ~525 ms, then zero-input rest produced zero spikes over 160 ms. With looming stimulation, GF output and takeoff were observed. With synapses blocked, input spikes persisted and output counts stayed zero. Fruit-odor stimulus evoked activity beyond the 313 edges.
- Navigation check takes off manually, changes clicked destinations, places an odor source, verifies hover and lands.
- Touch check covers source placement and dragging, orbit, switching panels and narrow layouts.

The test logs are simulation-derived observations. Repeated behavioral outcomes may vary with starting pose and sample timing. See [model assumptions](MODEL.md) for the unresolved scientific questions.

## Fixed-input references

The embedded reference traces use the published Brian2 implementation with the 783-derived data, 0.1 ms steps and a 2026 seed. A fixed-input mode reuses the recorded sensory spike times and compares downstream spikes over 120 ms. The fixed-input match checks numerical propagation under specified conditions. It does not validate free-flight dynamics, background activity or physiological parameter choices.
