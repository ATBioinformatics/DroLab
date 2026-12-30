# DroLab — Interactive Connectome-Driven Fruit Fly Laboratory

**Advanced Technology for Generative Cognition (ATGC) · v0.1.0 experimental release · Drosophila melanogaster**

DroLab is a browser-based scientific education and exploratory modeling environment. It couples a connectome-constrained spiking brain simulation to a three-dimensional virtual fruit fly and an interactive arena. Learners can manipulate stimuli, observe neural activity and compare behavioral outcomes.

[Download the offline demonstration (GitHub Releases)](https://github.com/ATBioinformatics/DroLab/releases) · [中文说明](docs/zh-CN.md) · [Scientific model](docs/MODEL.md) · [Data and attribution](docs/SOURCES.md) · [License and reuse](LICENSE.md) · [Verification](docs/VALIDATION.md)

![DroLab running an autonomous flight experiment, with the live brain view and neural output readouts](docs/preview.png)

## What the laboratory does

- **Whole-brain mode:** 138,639 neuron states and 15,091,983 directed neuron-pair connections from the Eon FlyWire v783-derived input tables. The absolute sum of signed connection counts is 54,492,922. This is the model's computational subset of the published adult female brain reconstruction.
- **Closed-loop embodiment:** odor, light, taste, contact and simplified flight feedback are encoded as spike inputs. In autonomous mode these inputs enter the same network. Selected descending neuron spike counts drive walking, steering, takeoff, flight and landing commands, which change the animal's next sensory input.
- **Experiments:** place several attractive/aversive odor, light and liquid sources; vary intensity and airflow; block modeled synaptic transmission; inspect activity and connection-event counters; compare fixed-input reference runs.
- **Manual control:** walking, flight, mouse-selected waypoints, hover and landing remain available. Manual commands take over from autonomous mode.
- **Offline execution:** the generated HTML embeds the model, solver, data and rendering assets. There is no server or account requirement at runtime.

## Try it

1. Download `ATGC-DroLab-WholeBrain-v0.1.0.zip` from [the release](https://github.com/ATBioinformatics/DroLab/releases/tag/v0.1.0). Extract the ZIP and open `ATGC DroLab-WholeBrain.html` in a modern Chromium browser with WebGL 2 and hardware acceleration.
2. Toggle **自主行动 (Autonomous behavior)**. The default 10 Hz background input is an explicit simulation assumption. In **神经实验 (Neural experiments)** set **模拟背景输入 (Simulated background input)** to 0 Hz for an initially resting network. Reset/restart between independent comparisons.
3. Use **布置环境 (Environment)** to select a stimulus and click once to place it. Drag its marker to move it. Select each time to create another source. While flying, click an empty patch of floor to navigate manually, press X to hover, or Space to take off/land.
4. Open **模型说明 (Model notes)** for references and assumptions, and inspect the output/event counts in **神经实验**. Time is explicitly simulation time. Heavy network activity can run considerably slower than real time.

The current application interface is in Simplified Chinese. [English quick-start and model instructions](docs/MODEL.md) accompany it.

## Build and reproduce

Node.js 18+ is sufficient to generate the offline file. All build inputs are included in this repository, subject to their respective licenses.

```sh
node src/drolab-wholebrain/build.cjs
node src/drolab-wholebrain/compare.cjs
node provenance/verify-data.cjs
```

The builder writes `ATGC DroLab-WholeBrain.html` at the root. The comparison reruns a 300 ms counterfactual using the same background input rates and PRNG seed, with 8,353 direct inputs to the original 18 output neurons nulled **in memory**. The on-disk data is left intact. [Verification and expected outcomes](docs/VALIDATION.md).

Optional browser checks use Playwright. See the verification guide for installation and commands. The repository has no Python dependencies for normal execution.

## Scientific interpretation

DroLab builds on the published adult fly wiring reconstruction, Shiu and colleagues' connectome-constrained LIF model, the Eon Systems model/data distribution, NeuroMechFly / FlyGym, and published studies of descending flight and landing circuits. The full bibliography and exact data transformations are in [Sources](docs/SOURCES.md).

Connectivity constrains propagation, while synaptic sign/strength, the external spike trains, output thresholds and the physics interface involve approximations. The simulation is a testable hypothesis and teaching tool. Its trajectories are not measurements from a living animal, and its autonomous mode has not been validated as a complete biological flight-control system.

### Why this project matters

- **Teaching nervous systems:** students can connect a sensory perturbation, neural spikes, muscle/locomotor readouts and behavioral feedback. They can make predictions, change a variable, and observe and discuss results.
- **Experimental reasoning:** matched seeds and ablations help illustrate causal hypotheses and the difference between anatomical connectivity and functional evidence.
- **Accessible visualization:** a self-contained laboratory lowers the setup cost for Exploring connectome-scale networks without a cloud service or specialist simulator installation.
- **Research communication:** researchers and educators can inspect the explicit model and identify which constraints need stronger experimental evidence. Results can be independently reproduced, challenged and refined.

### Open scientific questions

1. Can experimentally measured spontaneous firing patterns and neuromodulatory states explain ongoing and state-dependent activity across an adult fly brain?
2. How do the fly's internal states, neural populations and sensory cues jointly determine voluntary takeoff, flight orientation, transitions and landing-site choice?
3. How should signed synapse counts be converted into calibrated, cell-specific physiological conductances, delays, and excitation/inhibition?
4. Which brain-to-ventral-nerve-cord and proprioceptive circuits produce motor commands and feedback, including the transitions between walking and flying?
5. Can predictions be validated on held-out animals, under combined stimuli, causal neuron perturbations, and free-flight kinematic measurements?
6. How much variation comes from individual anatomy, learning, hunger, arousal, and environmental history?

See [model limitations and research roadmap](docs/MODEL.md) for concrete validation targets.

## Attribution, reuse and contact

This is an **experimental, non-commercial scientific education release**. FlyWire-derived connectivity and annotations are CC BY-NC 4.0. Attribution and license conditions travel with redistribution. Commercial use requires separate authorization from relevant rights holders. Code, datasets, third-party engines and ATGC branding have different rights, fully described in [LICENSE.md](LICENSE.md) and [Sources](docs/SOURCES.md). The project does not claim endorsement by upstream research groups.

Please cite both DroLab and the scientific sources you use. Use [Issues](https://github.com/ATBioinformatics/DroLab/issues) for reproducible defects, scientific corrections, references and collaboration proposals. Please include your version, stimulus settings, mode, observation and a reference when applicable.

Developed by **ATGC · Advanced Technology for Generative Cognition**.
