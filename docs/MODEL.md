# Scientific model and open research questions

## Scope and architecture

DroLab v0.1.0 implements a closed loop in an experimental browser simulation. The network has one state per indexed neuron during autonomous mode and propagates on the complete packed adjacency matrix.

```mermaid
flowchart LR
  E[Environment and body state] --> I[Encoded sensory and feedback spike input]
  B[Optional 10 Hz background assumption] --> N[Shared FlyWire-derived LIF network]
  I --> N
  N --> D[Descending neuron spike readouts]
  D --> P[Action mapping and physical control]
  P --> E
```

There are separate manual/escape reference engines when autonomy is off. They help reproduce fixed stimulation experiments and allow manual control. In autonomy their flight feedback readout uses the shared solver. The 313 historical input edges are already part of the complete graph, and the 18 selected target cells have 8,666 total direct input edges. The other 8,353 may participate without editing any weight in the original matrix. See [validation](VALIDATION.md) for the matched ablation.

### Neural dynamics

The solver is an event-driven CPU implementation based on the Shiu/Spiller leaky integrate-and-fire (LIF) equations and schedule. Resting potential is represented by zero relative to -52 mV; threshold is 7 mV above rest. Step 0.1 ms, membrane and synaptic time constants 20 and 5 ms, modeled transmission delay 1.8 ms, refractory period 2.2 ms. Stimulated neurons have zero modeled refractory period. Each signed synapse count contributes 0.275 mV to the synaptic state. Common parameters are used across cells. Direct input is drawn from a discrete seeded random process at 0.1 ms intervals, a finite-step approximation to a Poisson process. Neural states are retained through action transitions. Sparse integration skips states whose residual magnitude is negligible. All weights are computed from signed counts in the input data, not individually measured postsynaptic currents. Electrical synapses, detailed membrane channels, receptor-specific synaptic effects, delays, plasticity and physiological state are largely absent.

The sparse adjacency format and indexing are documented in [Sources](SOURCES.md). The model's indexed cells (138,639) differ from the 139,255 neurons in the FlyWire paper due to the computational data selection. No claim is made that every cell is firing at once.

### Input encoding and embodiment

| Channel | Data-grounded identity | Simulation assumptions |
|---|---|---|
| Attractive/aversive odor | ORN_DM1 and ORN_DA2 populations | Exponential attenuation over distance, airflow shift, simplified bilateral bias, max 200 Hz per channel. Mixed odor nonlinearity is a bounded union. |
| Sweet/bitter taste | Selected sugar and bitter GRNs | Contact proximity, relative strength and probability of an imposed spike. |
| Illumination | Subsample of type R7 photoreceptors | Distance, bilateral bias and simplified response; no full compound-eye image or spectral processing. |
| Antenna contact | Notebook-defined JO groups | 160 ms pulse; physical antenna biomechanics are not resolved. |
| Looming | Selected 104 LC4 cells and visual interneurons for flight feedback | 120 ms, 200 Hz mean input on button press; simplified geometry for obstacle optic expansion. |
| Altitude feedback | LPT27/LPT49 connections to DNa10; independent public calcium data | Estimate optic flow from vertical motion; use a dimensionless relative response ratio rather than inferring the precise electrophysiology. |
| Wing and steering feedback | DNg02-projecting interneurons and DNp03-related visual partners | Rate modulation from wing state, slip, turn and obstacle geometry. |

The body uses a modified NeuroMechFly / FlyGym model and MuJoCo for leg motion and a simplified airborne dynamical model. Flight uses a 500-sample FlySuite wing-angle cycle with 218 Hz reference wingbeat frequency, simplified aerodynamic force, inertia, drag and collision limits. Flight control includes an engineered stabilization/height controller, obstacle avoidance and landing sequence. The scene omits complete turbulent odor plumes and fluid mechanics, and has a simplified arena and optical model.

### Autonomous behavior

The default optional background rate is 10 Hz on 127 selected upstream partners. Those partners were chosen by selecting up to eight strongest positive inputs per 18 target neurons and taking their union. This rate and selection are modeling hypotheses, and the same neurons remain in the full graph with their other inputs and outputs. The background contribution is combined with any overlapping active sensory/feedback channel. Choose 0 Hz to remove it. In an initially quiescent zero-input rest state, the LIF equations yield no new spikes. A stimulus may still evoke activity.

Actions are read from a recent 40 ms spike window every 10 ms. Example readouts:

| Mode | Readout | Implemented action rule and limitation |
|---|---|---|
| Ground motion | DNp09 and MDN | Signed count difference mapped by a saturating gain to a gait command. |
| Ground steering | DNa02 and DNa01 | Bilateral count difference mapped to turn. Type and side labels follow the underlying tables. Some legacy named outputs use different side labels. |
| Takeoff | GF or DNp11 | At least one GF or two DNp11 spikes in the window can trigger an engineered takeoff routine. GF experiments support escape-related behavior; generalized voluntary takeoff from DNp11 is an extrapolation. |
| Airborne propulsion and turning | DNg02 (22 of 25 cells connected to selected feedback links) and DNb01 | Counts mapped to forward velocity and left/right yaw commands; DNg02 evidence concerns wing kinematics and DNb01 is part of a saccade network. The continuous conversion is a heuristic. |
| Landing | DNp07 and DNp10 | Both groups must fire, combined counts exceed DNp03, DNp11 and GF activity, minimum airborne window 40 ms and climb to 90% of target height. Then engineered descent/settling. Evidence supports landing-leg responses, while the complete rule and site selection are hypotheses. |

The optional background input, sensory gains, feedback gains, output windows, thresholds, and engineered mechanics are documented approximations. Flight duration is not assigned by an exploration/fatigue timer in this version. Motion is neither a recording of a biological fly nor a proof of a digital organism's consciousness.

### What further science is needed?

- Measure spontaneous spiking and correlations across cell types and states. Fit a model to neural recordings with held-out validation of rate, correlation, population dynamics and behavioral timing. Calcium responses alone cannot specify spike times. A 2026 preprint on [connectome-constrained spontaneous activity](https://www.biorxiv.org/content/10.64898/2026.08.21.745055v1.full) points toward this type of calibration. Its data/parameters are not incorporated here.
- Integrate more detailed cell-specific synaptic dynamics, transmitter/receptor identity, and neuromodulation. Compare prediction uncertainty across plausible parameters and connectomes.
- Model sensory organs and brain-to-VNC pathways, experimentally identified locomotor circuits and proprioception. Validate grounded limb, wing and posture feedback.
- Distinguish the neuronal correlates of voluntary takeoff, escape, landing selection, leg extension and cessation of flight using causal experiments. Test flight sequences with free-flying animals rather than interpreting one descending-neuron population as a complete decision.
- Validate against independent trajectories, including odor plume tracking under wind, light response, flight speed and directional statistics, transitions and latency under optogenetic stimulation or silencing. See [free-flight olfactory search data](https://doi.org/10.5061/dryad.gb5mkkx4x) for a potential held-out behavioral benchmark. Those tracks are not bundled or used for fitting.
- Deliver reproducible measurements across individuals, quantify numerical and model uncertainty, and compare ablations to independent biological perturbations.

The principal educational value is experimental reasoning about neural connectivity, perturbations and embodied feedback, not a substitute for experimental biology.
