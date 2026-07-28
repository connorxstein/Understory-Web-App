import { feetInches } from './units';
import type {
  DetailRecommendation,
  EnvelopeSystem,
  Junction,
  JunctionType,
  PanelConfig,
} from './types';

interface SystemOverlay {
  components?: string[];
  notes?: string[];
  risks?: string[];
  structure?: string;
}

interface DetailTemplate {
  code: string;
  title: string;
  condition: string;
  layers: DetailRecommendation['layers'];
  components: string[];
  notes: string[];
  risks: string[];
  bySystem?: Partial<Record<EnvelopeSystem, SystemOverlay>>;
}

export const SYSTEM_LABELS: Record<EnvelopeSystem, string> = {
  'unitized-curtainwall': 'Unitised curtain wall',
  'rainscreen-stud': 'Rainscreen over stud backup',
  'precast-concrete': 'Architectural precast concrete',
  'mass-timber-panel': 'Prefabricated mass timber panel',
};

export const JUNCTION_LABELS: Record<JunctionType, string> = {
  'wall-wall-corner-outside': 'Wall to wall — outside corner',
  'wall-wall-corner-inside': 'Wall to wall — inside corner',
  'wall-wall-vertical-joint': 'Wall to wall — vertical panel joint',
  'wall-wall-horizontal-joint': 'Wall to wall — horizontal stack joint',
  'wall-floor-base-at-grade': 'Wall to floor — base of wall at grade',
  'wall-floor-intermediate': 'Wall to floor — intermediate slab edge',
  'wall-roof-parapet': 'Wall to roof — parapet',
  'wall-roof-eave': 'Wall to roof — eave / low edge',
  'roof-parapet-corner': 'Roof — parapet corner',
  'opening-head': 'Opening — head',
  'opening-jamb': 'Opening — jamb',
  'window-sill': 'Window — sill',
  'door-threshold': 'Door — threshold',
};

/**
 * The detail catalogue. Each junction type resolves to one recommended
 * assembly, described by how each control layer carries through the joint.
 * System-specific overlays are merged over the base entry.
 */
export const DETAIL_CATALOG: Record<JunctionType, DetailTemplate> = {
  'wall-wall-corner-outside': {
    code: 'A-101',
    title: 'Outside corner — vertical',
    condition: 'Two wall planes meeting at a convex (external) corner, full building height.',
    layers: {
      water: 'Carry the drainage plane continuously around the corner; lap the corner piece over the adjacent wall membrane in shingle fashion.',
      air: 'Wrap the air barrier around the corner without a splice at the change of plane — locate any lap at least 6\" onto the flat.',
      vapour: 'Maintain the vapour control layer on the warm side through the corner; avoid a cold interior return.',
      thermal: 'Return continuous exterior insulation around the corner; two-dimensional heat loss is highest here.',
      structure: 'Provide a corner support that lets both wall planes move independently in-plane.',
    },
    components: [
      'Preformed corner flashing / corner unit',
      'Self-adhered air-and-water barrier corner transition membrane',
      'Continuous exterior insulation with staggered board joints at the corner',
      'Backer rod and sealant at the exposed joint (two-stage joint preferred)',
    ],
    notes: [
      'Prefer a factory-formed corner panel over a site-mitred joint — the corner is the hardest place to keep the barriers continuous.',
      'Coordinate the corner unit width with the panel module so the adjacent panel is not cut to a sliver.',
    ],
    risks: [
      'Thermal bridging and lowest interior surface temperature of the wall assembly — check condensation risk at design conditions.',
      'Highest local wind pressures on the façade occur in corner zones; increase anchor and fastener capacity accordingly.',
    ],
    bySystem: {
      'unitized-curtainwall': {
        components: ['Factory-assembled corner unit with mitred pressure plate and gasket loop'],
        notes: ['Do not split a corner across two shipping units unless the gasket loop can be closed on site.'],
      },
      'precast-concrete': {
        components: ['L-shaped return panel cast monolithically where crane capacity allows'],
        risks: ['Mitred returns are prone to chipping — specify a chamfer or quirk at the arris.'],
      },
      'mass-timber-panel': {
        notes: ['Detail an air-tight tape over the panel-to-panel corner seam before the insulation goes on.'],
      },
    },
  },

  'wall-wall-corner-inside': {
    code: 'A-102',
    title: 'Inside corner — vertical',
    condition: 'Two wall planes meeting at a reentrant (concave) corner, full building height.',
    layers: {
      water: 'Reentrant corners collect water — form the membrane into the corner with a fillet, no unsupported bridging.',
      air: 'Use a transition membrane with a bond break at the change of plane so movement does not tear the seal.',
      vapour: 'Continue the vapour control layer through; watch for a cold pocket behind furring in the corner.',
      thermal: 'Insulation thickness is effectively reduced at the reentrant; consider a local increase or a thermally broken sub-frame.',
      structure: 'Avoid tight-fitting panels; provide clearance for accumulated tolerance from two directions.',
    },
    components: [
      'Preformed inside-corner membrane with fillet or bond-break tape',
      'Compressible filler at the panel intersection',
      'Two-stage sealant joint with a drained outer seal',
      'Local insulation infill to keep the R-value through the corner',
    ],
    notes: [
      'Inside corners accumulate tolerance from both wall runs — size the joint for the sum, not the average.',
      'Where the corner is also a shear-wall return, confirm the anchor can take the doubled tributary load.',
    ],
    risks: [
      'Water and dirt concentrate here — highest staining and freeze-thaw exposure on the façade.',
      'Access for sealant replacement is poor; specify a joint profile that can be re-worked from a swing stage.',
    ],
  },

  'wall-wall-vertical-joint': {
    code: 'A-110',
    title: 'Vertical panel-to-panel joint',
    condition: 'Butt joint between adjacent envelope panels within the same storey.',
    layers: {
      water: 'Two-stage drained joint: rain screen outer seal, drained and vented cavity, continuous inner air seal.',
      air: 'The inner seal is the air barrier — it must be continuous and accessible for inspection before the outer seal is closed.',
      vapour: 'Keep the vapour control layer on the interior side of the joint; do not trap moisture between two impermeable seals.',
      thermal: 'Insulate the joint cavity to the same nominal value as the panel field; avoid an open thermal gap at the shim.',
      structure: 'Joint width must absorb panel fabrication tolerance, erection tolerance and thermal movement.',
    },
    components: [
      'Backer rod and sealant, or a gasketed dry joint',
      'Continuous interior air seal (wet seal or membrane)',
      'Drainage / weep path at the base of each joint',
      'Insulation infill or joint filler',
    ],
    notes: [
      'Nominal joint width is typically 5/8\" to 3/4\" for panelised systems; confirm against the panel length and the design temperature swing.',
      'Weep every joint at each horizontal — a drained joint that cannot discharge is a reservoir.',
    ],
    risks: [
      'Sealant is the shortest-lived component in the wall; plan for replacement without removing panels.',
    ],
    bySystem: {
      'unitized-curtainwall': {
        components: ['Interlocking male/female mullion halves with primary and secondary gaskets'],
        notes: ['The split mullion carries the pressure-equalised cavity — do not obstruct the vent slots.'],
      },
      'rainscreen-stud': {
        components: ['Open or baffled joint over a continuous sheathing membrane'],
        notes: ['With an open joint the sheathing membrane is the water barrier — specify a UV-stable product.'],
      },
      'precast-concrete': {
        notes: ['Design the joint for erection tolerance of ±3/4\"; a 3/8\" nominal joint will not close on site.'],
      },
    },
  },

  'wall-wall-horizontal-joint': {
    code: 'A-120',
    title: 'Horizontal stack joint',
    condition: 'Panel stacked above panel within a storey, away from the slab edge.',
    layers: {
      water: 'Lap upper panel membrane over the lower one; provide a flashed and drained horizontal with an upstand.',
      air: 'Continuous air seal at the interior face of the joint, lapped to the vertical joint seals.',
      vapour: 'Maintain the interior vapour control plane across the joint.',
      thermal: 'Insulate behind the flashing; a metal flashing carried through the insulation is a linear thermal bridge.',
      structure: 'Horizontal joints take the dead load of the panel above unless the panel is separately hung.',
    },
    components: [
      'Through-panel flashing with end dams and an upstand leg',
      'Setting shims / bearing pads',
      'Interior air seal lapped to the vertical joints',
      'Weeps at 24\" centres and at every vertical joint',
    ],
    notes: [
      'Every horizontal joint is a drainage collection point — it must weep to the exterior, not into the cavity below.',
      'Seal the intersection of the horizontal and vertical joints before closing either; the cross is the usual leak path.',
    ],
    risks: ['Ponding on the flashing leg if the slope to the exterior is less than 1:10.'],
  },

  'wall-floor-base-at-grade': {
    code: 'B-201',
    title: 'Base of wall at grade',
    condition: 'Envelope meeting the lowest slab, with the below-grade waterproofing transition.',
    layers: {
      water: 'Lap the wall water barrier over the below-grade waterproofing, minimum 8\" above finished grade; flash and weep the base.',
      air: 'Tie the wall air barrier to the slab with a transition membrane bonded to a primed concrete surface.',
      vapour: 'Continue the under-slab vapour retarder up and onto the wall to close the loop.',
      thermal: 'Return the exterior insulation below grade past the frost line, or provide a thermal break at the slab edge.',
      structure: 'Anchor into sound concrete at least 4\" from the slab edge; allow for slab construction tolerance.',
    },
    components: [
      'Through-wall base flashing with end dams and weeps',
      'Transition membrane from wall air barrier to slab / foundation waterproofing',
      'Sub-slab vapour retarder turned up at the perimeter',
      'Perimeter insulation (rigid, moisture-tolerant) returning below grade',
      'Levelling shims and non-shrink grout under the first panel course',
    ],
    notes: [
      'Hold the panel base above finished grade so splash-back and snow do not sit against the cladding.',
      'This is the one detail that is buried by later trades — inspect and photograph the transition before backfill.',
    ],
    risks: [
      'The most common source of persistent water entry in the envelope.',
      'Uninsulated slab edges account for a large share of perimeter heat loss and are a condensation risk on the interior floor.',
    ],
    bySystem: {
      'unitized-curtainwall': {
        components: ['Base sill receptor with a drained sub-sill and end dams'],
      },
      'mass-timber-panel': {
        components: ['Capillary break and sacrificial sill under the bottom plate'],
        risks: ['Timber at the base is at risk of decay — keep it a minimum of 8\" clear of grade and detail for drying.'],
      },
    },
  },

  'wall-floor-intermediate': {
    code: 'B-210',
    title: 'Wall to intermediate floor — slab edge',
    condition: 'Envelope passing an occupied floor slab; the panel is supported at or hung from the slab edge.',
    layers: {
      water: 'Flash the horizontal at the slab line and weep to the exterior; do not rely on the slab edge to shed water.',
      air: 'Bridge the air barrier across the slab edge with a membrane bonded to the underside and top of the slab.',
      vapour: 'Keep the vapour control layer continuous past the slab; the slab itself is not a vapour control layer.',
      thermal: 'The slab edge is the dominant linear thermal bridge — carry exterior insulation past it or specify a structural thermal break.',
      structure: 'Gravity anchor at the slab with a separate lateral tie-back; allow for live-load and creep deflection of the slab above.',
    },
    components: [
      'Gravity and lateral anchors with slotted holes / shim packs for three-way adjustment',
      'Perimeter fire containment: mineral wool safing with a smoke seal, continuous around the slab edge',
      'Air barrier transition membrane over the slab edge',
      'Exterior insulation carried past the slab edge',
      'Horizontal flashing with weeps',
    ],
    notes: [
      'Coordinate the anchor zone with slab-edge reinforcement and any post-tensioning — no drilling into the tendon zone.',
      'Perimeter fire containment must be installed before the panel is closed in; sequence it into the erection cycle.',
      'Allow for inter-storey drift as well as static movement where the building is in a seismic or high-wind region.',
    ],
    risks: [
      'Untreated slab edges can cut the effective R-value of the wall by 30–50% on a typical floor-to-floor.',
      'Anchor eccentricity at the slab edge induces a torsional load — confirm with the structural engineer.',
    ],
    bySystem: {
      'unitized-curtainwall': {
        components: ['Anchor at each mullion at the slab edge; stack joint aligned above the finished floor'],
        notes: ['The stack joint takes the inter-storey movement — do not seal it rigidly.'],
      },
      'precast-concrete': {
        components: ['Cast-in anchor channels or weld plates at the slab edge'],
        notes: ['Bearing connections at the bottom, tie-backs at the top; never two bearing connections on one panel.'],
      },
      'rainscreen-stud': {
        notes: ['Where the stud backup is by-pass framing, the framing crosses the slab edge — the air barrier still has to be continuous behind it.'],
      },
    },
  },

  'wall-roof-parapet': {
    code: 'C-301',
    title: 'Wall to roof — parapet',
    condition: 'Wall continuing above the roof plane as an upstand, capped and flashed.',
    layers: {
      water: 'Carry the roof membrane up the inside face, over the top of the parapet, and terminate under a sloped coping with a drip on both sides.',
      air: 'Join the roof air barrier to the wall air barrier over the parapet — the parapet is inside the pressure boundary at its base and outside at its cap.',
      vapour: 'Continue the roof vapour control layer up the parapet and lap it to the wall vapour control layer.',
      thermal: 'Insulate the parapet on all three exposed faces; an uninsulated parapet is a fin radiator around the whole roof.',
      structure: 'Design the parapet as a cantilever for wind uplift and for the coping fixings.',
    },
    components: [
      'Sloped metal coping with continuous cleat and concealed splice plates',
      'Membrane base flashing turned up minimum 8\" above the finished roof',
      'Cant strip / transition at the roof-to-parapet angle',
      'Parapet insulation on the inner face, top and outer face',
      'Air barrier transition membrane from roof deck to wall',
    ],
    notes: [
      'Slope the coping back toward the roof so run-off does not stain the façade.',
      'Where the parapet is short, confirm the membrane upstand still clears the design snow and ponding depth.',
    ],
    risks: [
      'Wind uplift is highest at the roof perimeter and corners — increase the fastening density in these zones.',
      'A poorly insulated parapet drives ice damming and interior condensation at the wall head.',
    ],
    bySystem: {
      'unitized-curtainwall': {
        components: ['Head receptor with a live seal to the parapet framing, allowing vertical movement'],
      },
      'mass-timber-panel': {
        risks: ['Keep the timber deck on the warm side of the insulation at the parapet and protect it from construction wetting.'],
      },
    },
  },

  'wall-roof-eave': {
    code: 'C-302',
    title: 'Wall to roof — eave / low edge',
    condition: 'Roof plane terminating at the top of the wall with a fascia or overhang rather than an upstand.',
    layers: {
      water: 'Drip edge over the fascia, roof membrane or underlay lapped over it; gutter sized for the roof catchment.',
      air: 'Bring the wall air barrier up to meet the roof/ceiling air barrier at the wall head — this is a common gap.',
      vapour: 'Continue the ceiling vapour control layer to the wall head without perforation from services or hangers.',
      thermal: 'Maintain full insulation depth over the wall plate; use a raised heel or a tapered build-up so the depth is not pinched at the eave.',
      structure: 'Tie the roof structure down to the wall for uplift; the eave sees the largest suction on the roof.',
    },
    components: [
      'Metal drip edge / fascia with continuous cleat',
      'Ventilation baffle where the roof cavity is vented',
      'Air barrier transition from wall head to ceiling plane',
      'Insulation dam maintaining full depth over the wall',
      'Gutter and downpipe with an overflow path',
    ],
    notes: [
      'An overhang is the cheapest rain protection the wall will ever get — extend it where the exposure warrants it.',
      'Where the roof is vented, do not let the insulation or the air seal block the intake.',
    ],
    risks: [
      'Pinched insulation at the eave causes cold spots and, in cold climates, ice damming.',
      'Uplift failure at the eave typically unzips the rest of the roof.',
    ],
  },

  'roof-parapet-corner': {
    code: 'C-310',
    title: 'Parapet corner',
    condition: 'Change of direction in the parapet, where the coping and the membrane both turn.',
    layers: {
      water: 'Preformed membrane corner, fully adhered; mitred coping corner with a soldered or welded joint, not a sealed butt.',
      air: 'Continuous transition membrane wrapping the corner in one piece.',
      vapour: 'Continue the vapour control layer around the corner without a splice at the change of plane.',
      thermal: 'Insulate the mitre; the corner is a three-dimensional heat loss point.',
      structure: 'Corner is the stiffest point of the parapet — allow the straight runs to move relative to it.',
    },
    components: [
      'Preformed / factory-mitred coping corner',
      'Preformed membrane corner boot',
      'Expansion joints in the coping within 3–6 ft of the corner',
    ],
    notes: [
      'Take the coping expansion joint away from the corner itself so the mitre is not asked to move.',
    ],
    risks: ['Highest wind uplift on the entire roof occurs at the parapet corners.'],
  },

  'opening-head': {
    code: 'D-401',
    title: 'Opening head',
    condition: 'Top of a window or door opening, where the wall is carried over the hole.',
    layers: {
      water: 'Head flashing with end dams and a drip, lapped under the wall water barrier above and over the frame flange below.',
      air: 'Continuous air seal between the frame and the rough opening, tied into the wall air barrier with a transition membrane.',
      vapour: 'Interior air/vapour seal at the frame perimeter; do not rely on the interior trim to close the gap.',
      thermal: 'Insulate the shim space with low-expansion foam or mineral wool; carry exterior insulation over the head to break the lintel.',
      structure: 'Lintel or header sized for the tributary load, with the specified bearing at each end.',
    },
    components: [
      'Head flashing with end dams and a sloped, drip-edged leg',
      'Lintel / header with full bearing each end',
      'Transition membrane from the wall barrier onto the frame flange',
      'Low-expansion foam or mineral wool in the shim space',
      'Backer rod and sealant at the exterior joint',
    ],
    notes: [
      'Leave a deflection gap above the frame — typically 3/8" to 1/2" — so the header does not load the unit.',
      'Shingle-lap the sequence: sill pan first, then jambs, then head, each lapping over the one below.',
    ],
    risks: [
      'Head flashing without end dams simply delivers water into the jambs.',
      'An uninsulated lintel is a straight thermal bridge across the full width of every opening.',
    ],
    bySystem: {
      'mass-timber-panel': {
        notes: ['Openings are usually CNC-cut in the panel — confirm the header is designed for the cut, not added after.'],
      },
      'precast-concrete': {
        notes: ['Cast the opening head with a drip groove; a surface-applied drip will not survive handling.'],
      },
    },
  },

  'opening-jamb': {
    code: 'D-402',
    title: 'Opening jamb',
    condition: 'Vertical side of a window or door opening, both sides of every opening.',
    layers: {
      water: 'Wrap the water barrier into the reveal and onto the frame; jamb membrane laps over the sill pan and under the head flashing.',
      air: 'Air seal the frame-to-rough-opening gap continuously up both jambs, connecting the head and sill seals into one loop.',
      vapour: 'Keep the interior seal continuous around the full perimeter — the corners are where it is usually missed.',
      thermal: 'Insulate the jamb shim space; where the wall is thick, consider a splayed reveal to keep daylight.',
      structure: 'Anchor the frame through the shims into the jamb studs or the panel edge, not through the flange alone.',
    },
    components: [
      'Self-adhered jamb flashing lapped over the sill pan',
      'Frame anchors at the spacing given by the manufacturer',
      'Shims at every anchor, with insulation between',
      'Interior air seal and exterior sealant joint',
    ],
    notes: [
      'The jamb is where the head, sill and wall barriers all have to meet — detail the two bottom corners explicitly.',
      'A thick wall makes a deep reveal; confirm the reveal depth against the daylight and egress requirements for the room.',
    ],
    risks: ['Anchoring through the nailing flange alone will not hold a door against wind and use.'],
  },

  'window-sill': {
    code: 'D-403',
    title: 'Window sill',
    condition: 'Bottom of a window opening — the collection point for anything the wall above sheds.',
    layers: {
      water: 'Sloped sill pan with a back dam and end dams, draining to the exterior; the pan is the last line of defence, so it goes in first.',
      air: 'Air seal behind the back dam, not in front of it, so any water that gets in can still drain out.',
      vapour: 'Interior vapour seal at the frame; keep it clear of the drainage path.',
      thermal: 'Insulate under the sill; a cold sill is the first place condensation shows up in winter.',
      structure: 'Continuous bearing under the frame at the shim points; do not let the unit span the pan.',
    },
    components: [
      'Preformed or membrane sill pan with back dam and end dams',
      'Sloped sub-sill or bevelled shim, minimum 1:12 to the exterior',
      'Setting blocks / shims at the quarter points',
      'Exterior sill trim or metal sill with a drip',
    ],
    notes: [
      'Do not seal the exterior face of the sill continuously — leave the drainage path open at the bottom.',
      'Slope any projecting sill trim away from the wall and return the ends into the jambs.',
    ],
    risks: [
      'The single most common leak location in a wall with openings.',
      'A flat or back-sloped sill pan holds water at the frame joint indefinitely.',
    ],
  },

  'door-threshold': {
    code: 'D-404',
    title: 'Door threshold',
    condition: 'Bottom of a door opening, where the envelope meets the floor and has to stay walkable.',
    layers: {
      water: 'Pan flashing under the full threshold with upturned back and end dams, discharging over the floor waterproofing.',
      air: 'Compression weatherstrip plus a sealed threshold-to-pan joint; the sweep alone is not an air seal.',
      vapour: 'Continue the floor vapour retarder to the threshold and seal it to the pan.',
      thermal: 'Thermally broken threshold; insulate the slab edge below it so the floor inside stays warm.',
      structure: 'Solid, level bearing across the full threshold width — no unsupported span at the pan.',
    },
    components: [
      'Sub-sill pan flashing with end dams and a back dam',
      'Thermally broken, adjustable threshold',
      'Compression weatherstripping and an adjustable door sweep',
      'Drainage mat or sloped hard surface falling away from the door',
    ],
    notes: [
      'Keep the accessible threshold height to 1/2" maximum with a bevelled rise; a taller upstand is easier to waterproof but is not accessible.',
      'Give the door an overhang or a recess if the exposure is anything other than sheltered.',
    ],
    risks: [
      'Thresholds sit at the bottom of the wall drainage path and take the splash-back as well.',
      'Trip hazard and water entry pull in opposite directions here — resolve it deliberately, not on site.',
    ],
    bySystem: {
      'mass-timber-panel': {
        risks: ['Protect the timber under the threshold with a full-width membrane; this is a decay-prone spot.'],
      },
    },
  },
};

const merge = (template: DetailTemplate, system: EnvelopeSystem) => {
  const overlay = template.bySystem?.[system];
  return {
    components: [...template.components, ...(overlay?.components ?? [])],
    notes: [...template.notes, ...(overlay?.notes ?? [])],
    risks: [...template.risks, ...(overlay?.risks ?? [])],
    layers: overlay?.structure
      ? { ...template.layers, structure: overlay.structure }
      : template.layers,
  };
};

/**
 * Rolls the enumerated junctions up into one recommended detail per condition,
 * with the quantity of each and where it occurs.
 */
export function buildDetailSchedule(
  junctions: Junction[],
  config: PanelConfig,
): DetailRecommendation[] {
  const grouped = new Map<JunctionType, Junction[]>();
  for (const junction of junctions) {
    const bucket = grouped.get(junction.type);
    if (bucket) bucket.push(junction);
    else grouped.set(junction.type, [junction]);
  }

  const recommendations: DetailRecommendation[] = [];
  for (const [type, group] of grouped) {
    const template = DETAIL_CATALOG[type];
    if (!template) continue;
    const merged = merge(template, config.system);
    const unit = group[0].unit;
    recommendations.push({
      code: template.code,
      title: template.title,
      junctionType: type,
      condition: template.condition,
      layers: merged.layers,
      components: merged.components,
      notes: template.code === 'C-301' && config.parapetHeight > 0
        ? [...merged.notes, `Parapet upstand modelled at ${feetInches(config.parapetHeight)} above the roof slab.`]
        : merged.notes,
      risks: merged.risks,
      quantity: group.reduce((sum, j) => sum + j.quantity, 0),
      unit,
      occurrences: group.length,
      locations: group.map((j) => j.location),
    });
  }

  return recommendations.sort((a, b) => a.code.localeCompare(b.code));
}
