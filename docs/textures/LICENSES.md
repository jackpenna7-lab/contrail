# Ground PBR textures

All from ambientCG (https://ambientcg.com), license CC0 1.0 (public domain). Downloaded 2026-11-14, 1K JPG sets, packed into vertical strips (grass, soil, asphalt, concrete): ground_albedo.jpg = Color x AO, ground_nr.jpg = NormalGL.xy + Roughness.

- Grass004 https://ambientcg.com/view?id=Grass004
- Ground037 https://ambientcg.com/view?id=Ground037
- Asphalt031 https://ambientcg.com/view?id=Asphalt031
- Concrete034 https://ambientcg.com/view?id=Concrete034

## Round 6 (2K atlases, KTX2)
- ground_*: ambientCG Grass004, Ground037, Asphalt031, Concrete034 (2K, CC0). KTX2: ETC1S albedo, UASTC normal+roughness.
- facade_*: ambientCG Bricks076C, Concrete031, Plaster001, PaintedPlaster017 (2K, CC0). https://ambientcg.com (CC0 1.0)

## Round d13 (4K ground atlas)
- ground4k_albedo.ktx2: ambientCG Grass004, Ground037, Asphalt031, Concrete034 at 4K per layer (CC0), 4096x16384 strip, Color x AO, max-quality ETC1S with a full Lanczos mip chain. Used where the GPU supports 16k textures (paired with the 2K UASTC normal/roughness atlas); the 2K set remains the fallback.

## Round d14 (4K ground texture arrays)
- ground4k_ar_arr.ktx2: same ambientCG CC0 sources as d13 (Grass004, Ground037, Asphalt031, Concrete034, 4K per layer) as a 4-layer 4096x4096 texture array: RGB = Color x AO, A = roughness; max-quality ETC1S, full mip chain. Replaces ground4k_albedo.ktx2 (a single 4096x16384 ETC1S image exceeds the Basis transcoder limit, so d13 silently fell back to the 2K JPEG atlas).
- ground4k_n_arr.ktx2: the matching 4K normal maps as a 4-layer array in Basis ETC1S normal mode (X in RGB, Y in A). CC0.
