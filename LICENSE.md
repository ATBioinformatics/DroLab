# License and reuse

This repository has multiple kinds of material. Copyright and third-party terms apply per component; the repository does not assert a single blanket license over the included data and code.

The public release is provided for non-commercial education, research and evaluation. ATGC retains rights in its original additions and brand assets. The public distribution permits accessing the code and running the included demonstration for these purposes, consistent with third-party terms. For additional rights to ATGC's own material or authorization for commercial use, contact the project owner. No additional restriction is asserted over independently licensed third-party material, nor are any third-party rights relicensed here.

| Component | Terms |
|---|---|
| FlyWire-derived data, including packed connectivity, indexed annotations and derived simulated reference outputs | [CC BY-NC 4.0](https://creativecommons.org/licenses/by-nc/4.0/legalcode). Credit FlyWire Consortium, Dorkenwald et al., Schlegel et al., Eon Systems for the processed input tables and the cited source studies. Indicate modifications (see [provenance](docs/SOURCES.md)). Distribute and use for non-commercial purposes under the applicable license. |
| Shiu/Spiller original software and covered materials | MIT, [full notice](licenses/Shiu-Spiller-MIT.txt). |
| Eon Systems fly-brain | Current upstream repository generally declares GPL-2.0-or-later, with the Shiu/Spiller Brian2 materials retaining MIT. [Upstream GPL notice](licenses/Eon-upstream-GPL-2.0.txt). This distribution includes FlyWire-derived packed data and reference results, with source attribution. DroLab's JS solver implements the published model equations; it does not bundle Eon's general-purpose GPL-licensed framework/runners. |
| FlyGym and MuJoCo (embedded adapters, meshes and engine) | Apache-2.0, original license and notices [here](licenses/BodyEngine-NOTICES.txt); adapted code is identified with source and modifications. |
| Three.js r169 | MIT, original notice in [BodyEngine-NOTICES.txt](licenses/BodyEngine-NOTICES.txt). |
| FlySuite wing data and corresponding JSON conversion | MPL-2.0, [full text](licenses/FlySuite-MPL-2.0.txt). Source-format NPY and converted JSON are both included. |
| CaltechDATA altitude measurements and summary | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/legalcode), scholarly attribution in [sources](docs/SOURCES.md). |
| DroLab's original interface, original explanatory documents and ATGC logos | ATGC rights retained. ATGC branding is not a grant of trademark rights or endorsement. |

Refer to each upstream license for its precise permissions and requirements. The GitHub host, upstream researchers and maintainers do not endorse DroLab. The release is experimental and provided as-is, without warranties. If you identify an attribution or provenance issue, please open an issue with the relevant source information.

Commercial deployment of the FlyWire-dependent demonstration is outside the scope of this public release and requires obtaining the appropriate permissions. Providing it publicly for non-commercial scientific/teaching evaluation is the stated purpose of this repository.
