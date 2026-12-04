#!/usr/bin/env python3
"""Turns the game export (data/export.json, written by WikiExporter) plus hand-written data/machines.json
into src/generated/bundle.json, which every page imports. Also prepares fluid icons.
Item icons and facts come straight from the game (assets/game-icons, export.json)."""
import io, json, os, pathlib, re, sys, zipfile, glob
from PIL import Image
sys.path.insert(0, str(pathlib.Path(__file__).parent))
from classify import classify

WIKI = pathlib.Path(__file__).resolve().parents[1]
ROOT = pathlib.Path(os.environ.get('IC2A_MOD', pathlib.Path.home() / 'IdeaProjects/IC2Additions'))   # the mod's repo
if not (ROOT / 'src/main/resources/assets/ic2additions').is_dir():
    sys.exit(f'Mod repo not found at {ROOT}. Set IC2A_MOD to its folder.')
RES = ROOT / 'src/main/resources/assets/ic2additions'
export = json.load(open(WIKI / 'data/export.json'))
machines_def = json.load(open(WIKI / 'data/machines.json'))

# ---------- items ----------
items = {}
for key, p in export['items'].items():
    icon = f"assets/game-icons/{p['file']}"
    items[key] = {'name': p['name'], 'icon': icon if (WIKI / 'public' / icon).exists() else None, 'registry': p['registry'],
                  'rarity': p['rarity'], 'maxStack': p['maxStack'], 'maxDamage': p['maxDamage']}

# ---------- sort this mod's items into wiki sections ----------
overrides = json.load(open(WIKI / 'data/item-category-overrides.json'))
raw = export['items']
for key, it in items.items():
    c = classify(key, raw[key], overrides)
    if c not in ('hidden', 'machine'): it['cat'] = c
# armor reads by tier (data/armor-order.json, weakest first), each set helmet -> chestplate -> leggings -> boots
armor_sets = json.load(open(WIKI / 'data/armor-order.json'))
SLOTS = ['head', 'chest', 'legs', 'feet']
packs = json.load(open(WIKI / 'data/pack-order.json'))
for key, it in items.items():
    if it.get('cat') != 'armor': continue
    name = key.split(':')[1]
    if name in packs:                          # packs come after the armor sets, on their own row
        it['order'] = (len(armor_sets) + 1) * 10 + packs.index(name)
        if packs.index(name) == 0: it['rowStart'] = True
        continue
    tier = next((n for n, prefix in enumerate(armor_sets) if name.startswith(prefix + '_')), len(armor_sets))
    if tier == len(armor_sets): print('armor not in data/armor-order.json (listed last):', key)
    it['order'] = tier * 10 + SLOTS.index(raw[key]['slot'])
# weapons follow data/weapon-order.json; a magazine (<gun>_mag) is shown directly under its gun
weapon_order = json.load(open(WIKI / 'data/weapon-order.json'))
for key, it in items.items():
    if it.get('cat') != 'weapons': continue
    mod, name, meta = key.split(':')
    base = name[:-4] if name.endswith('_mag') else name
    it['order'] = weapon_order.index(base) if base in weapon_order else len(weapon_order)
    if name == 'advanced_saber': it['rowStart'] = True     # sabers go on their own row, below the guns
    gun = f'{mod}:{base}:{meta}'
    if base != name and gun in items: it['under'] = gun
# tools: data/tool-order.json lists them as rows (one tool family per row, weakest first)
tool_rows = json.load(open(WIKI / 'data/tool-order.json'))
tool_pos = {name: (r, c) for r, row in enumerate(tool_rows) for c, name in enumerate(row)}
for key, it in items.items():
    if it.get('cat') != 'tools': continue
    if key.split(':')[1] not in tool_pos: print('tool not in data/tool-order.json (listed last):', key)
    r, c = tool_pos.get(key.split(':')[1], (len(tool_rows), 0))
    it['order'] = r * 100 + c
    if c == 0: it['rowStart'] = True
# batteries (energy crystals) by tier: data/crystal-order.json, weakest first
crystals = json.load(open(WIKI / 'data/crystal-order.json'))
for key, it in items.items():
    if it.get('cat') != 'batteries': continue
    name = key.split(':')[1]
    it['order'] = crystals.index(name) if name in crystals else len(crystals)

# ---------- armor stats for the item pages: numbers from the mod's config defaults and armor classes ----------
config_all = (ROOT / 'src/main/java/com/ic2additions/util/config/IC2AConfig.java').read_text()
config = {var: {'true': True, 'false': False}[v] if v in ('true', 'false') else float(v.replace('_', '')) if kind == 'Float' else int(v.replace('_', ''))
          for var, kind, v in re.findall(r'(\w+)\s*=\s*config\.get(Int|Float|Boolean)\("\w+",\s*C\d+,\s*(true|false|\d[\d_.]*)F?', config_all)}
ARMOR = ROOT / 'src/main/java/com/ic2additions/objects/items/armor'
# item name prefix -> (set id, prefix of its config variables)
ELECTRIC_SETS = {'nano_new': ('nano', 'nanoArmor'), 'advanced_nano': ('advNano', 'advNano'), 'seraphim_mk2': ('seraphim', 'seraphim'),
                 'prototype_quant': ('protoQuant', 'protoQuant'), 'advanced_quantum': ('advQuant', 'advQuant'), 'molecular': ('molecular', 'molecular')}
PACK_ITEMS = {'advanced_pack': ('advPack', 'advPack'), 'ultimate_pack': ('ultimatePack', 'ultimatePack'), 'unreal_pack': ('unrealPack', 'unrealPack'),
              'advanced_electric_jetpack': ('advJetpack', 'advJetpack')}
PLAIN_SETS = {'fire_proximity': ('fireProx', 'ItemFireProximityArmor'), 'thermo_hazmat': ('thermoHazmat', 'ItemThermohazmatArmor')}
# share of damage each slot can block (ItemArmorElectric.getBaseAbsorptionRatio in IC2)
SLOT_SHARE = {'head': 0.15, 'chest': 0.4, 'legs': 0.3, 'feet': 0.15}
# the quantum sets have no absorption setting: their classes use 1.2 for the chestplate and 1.0 for the rest
QUANTUM = {'protoQuant', 'advQuant'}

def electric_stats(set_id, prefix, slot):
    a = {'set': set_id, 'slot': slot, 'charge': config[prefix + 'MaxCharge'], 'transfer': config[prefix + 'Transfer'], 'tier': config[prefix + 'Tier']}
    ratio = {s: (1.2 if s == 'chest' else 1.0) if set_id in QUANTUM else config.get(prefix + 'Absorption') for s in SLOT_SHARE}
    if ratio[slot] is not None:
        a.update(blocks=round(SLOT_SHARE[slot] * ratio[slot], 4), setBlocks=round(sum(SLOT_SHARE[s] * ratio[s] for s in SLOT_SHARE), 4),
                 perDamage=config[prefix + 'EnergyPerDmg'])
    for flag, field in (('FireImmune', 'fireImmune'), ('FallCancel', 'fallCancel')):
        if config.get(prefix + flag): a[field] = True
    for bonus in ('Strength', 'Haste'):
        if config.get(prefix + bonus): a[bonus.lower()] = config[prefix + bonus + 'Level']
    return a

for key, it in items.items():
    if not key.startswith('ic2additions:') or it.get('cat') != 'armor': continue
    name = key.split(':')[1]
    slot = export['items'][key]['slot']
    if name in PACK_ITEMS:
        it['armor'] = electric_stats(*PACK_ITEMS[name], slot); continue
    prefix = next((p for p in [*ELECTRIC_SETS, *PLAIN_SETS] if name.startswith(p + '_')), None)
    if prefix is None: print('armor without stats (add it to build-data.py):', key); continue
    if prefix in ELECTRIC_SETS:
        it['armor'] = electric_stats(*ELECTRIC_SETS[prefix], slot); continue
    set_id, java = PLAIN_SETS[prefix]
    # ArmorMaterial lists its protection as boots, leggings, chestplate, helmet
    points = dict(zip(('feet', 'legs', 'chest', 'head'), map(int, re.search(r'new int\[\]\{([\d, ]+)\}', (ARMOR / f'{java}.java').read_text())[1].split(','))))
    it['armor'] = {'set': set_id, 'slot': slot, 'points': points[slot], 'setPoints': sum(points.values())}

# ---------- weapon stats for the item pages ----------
# gun name -> prefix of its config variables; its magazine is <gun>_mag and shares storage, tier and charging speed
GUNS = {'laser_rifle': 'laserRifle', 'automatic_laser_rifle': 'autoRifle', 'laser_shotgun': 'shotgun'}
SABERS = {'advanced_saber': ('advSaber', 'ItemAdvancedSaber'), 'quantum_saber': ('quantumSaber', 'ItemQuantumSaber')}
for key, it in items.items():
    if not key.startswith('ic2additions:') or it.get('cat') != 'weapons': continue
    name = key.split(':')[1]
    base = name.removesuffix('_mag')
    if base in GUNS:
        p = GUNS[base]
        w = {'kind': 'gun' if base == name else 'mag', 'gun': base, 'charge': config[p + 'MaxCharge'], 'transfer': config[p + 'Transfer'], 'tier': config[p + 'Tier']}
        pellets = config.get(p + 'Pellets')
        w['perShot'] = config[p + 'EuPerPellet'] * pellets if pellets else config[p + 'EuPerShot']
        if base == name:
            w.update(damage=config[p + ('DamagePerPellet' if pellets else 'Damage')], range=config[p + 'Range'],
                     delay=config.get(p + 'Cooldown', config.get(p + 'FireDelay')))
            if pellets: w.update(pellets=pellets, spread=config[p + 'Spread'])
        it['weapon'] = w
    elif name in SABERS:
        p, java = SABERS[name]
        off = int(re.search(r'int dmg = (\d+);', (ROOT / f'src/main/java/com/ic2additions/objects/items/tool/{java}.java').read_text())[1])
        it['weapon'] = {'kind': 'saber', 'charge': config[p + 'MaxCharge'], 'transfer': config[p + 'Transfer'], 'tier': config[p + 'Tier'],
                        'damage': config[p + 'ActiveDmg'], 'offDamage': off}
    else: print('weapon without stats (add it to build-data.py):', key)

# ---------- tool stats for the item pages ----------
item_init_java = (ROOT / 'src/main/java/com/ic2additions/init/ItemInit.java').read_text()
TOOL_JAVA = ROOT / 'src/main/java/com/ic2additions/objects/items/tool'
# tool name -> (config prefix, mining level set in its class)
DRILLS = {'advanced_drill': ('advDrill', 'Diamond'), 'nano_drill': ('nanoDrill', 'Iridium'), 'quantum_drill': ('quantumDrill', 'Iridium')}
VAJRAS = {'vajra': 'vajra', 'advanced_vajra': 'advVajra'}
vajra_cost = int(re.search(r'super\(null, (\d+), HarvestLevel', (TOOL_JAVA / 'ItemVajra.java').read_text())[1])
# every drill class hands IC2's base class the same energy per mined block
drill_costs = {int(re.search(r'super\(\s*name,\s*(\d+),', (TOOL_JAVA / f'Item{c}.java').read_text())[1]) for c in ('AdvancedDrill', 'NanoDrill', 'QuantumDrill')}
assert len(drill_costs) == 1, 'the drills no longer share one energy cost per block'
multi_java = (TOOL_JAVA / 'ItemMultiTool.java').read_text()
multi = {n: float(v.replace('_', '')) for n, v in re.findall(r'static final (?:double|int)\s+(\w+)\s*=\s*([\d_.]+);', multi_java)}

for key, it in items.items():
    if not key.startswith('ic2additions:') or it.get('cat') != 'tools': continue
    name = key.split(':')[1]
    if name in DRILLS:
        p, level = DRILLS[name]
        it['tool'] = {'kind': 'drill', 'level': level, 'speed': config[p + 'Efficiency'], 'perBlock': next(iter(drill_costs)), 'areaCost': config[p + 'EnergyCost'],
                      'charge': config[p + 'MaxCharge'], 'transfer': config[p + 'Transfer'], 'tier': config[p + 'Tier']}
    elif name in VAJRAS:
        p = VAJRAS[name]
        # both Vajras attack with vajraAttackDamage: ItemVajra.hitEntity does not read the advanced one
        it['tool'] = {'kind': 'vajra', 'level': 'Iridium', 'speed': config[p + 'Efficiency'], 'perBlock': vajra_cost, 'damage': config['vajraAttackDamage'],
                      'charge': config[p + 'MaxCharge'], 'transfer': config[p + 'Transfer'], 'tier': config[p + 'Tier']}
    elif name == 'gravitool':
        it['tool'] = {'kind': 'multitool', 'charge': int(multi['MAX_CHARGE']), 'transfer': int(multi['TRANSFER']), 'tier': int(multi['TIER']),
                      'costs': {c: int(multi['COST_' + c.upper()]) for c in ('hoe', 'tap', 'rotate', 'screw')}}
    else: print('tool without stats (add it to build-data.py):', key)

# ---------- energy crystals and wind rotors for the item pages ----------
battery_args = {n: (int(c.replace('_', '')), int(float(t)), int(tier)) for n, c, t, tier in
                re.findall(r'new BaseItemBattery\("(\w+)",\s*([\d_]+),\s*([\d.]+)D,\s*(\d+)\)', item_init_java)}
for key, it in items.items():
    if not key.startswith('ic2additions:') or it.get('cat') not in ('batteries', 'rotors'): continue
    name = key.split(':')[1]
    if it['cat'] == 'batteries' and name in battery_args:
        it['battery'] = dict(zip(('charge', 'transfer', 'tier'), battery_args[name]))
    elif it['cat'] == 'rotors' and name.removesuffix('_rotor') + 'RotorRadius' in config:
        p = name.removesuffix('_rotor') + 'Rotor'
        # IC2 uses the value the config calls "radius" as the rotor's full width
        it['rotor'] = {'size': config[p + 'Radius'], 'durability': config[p + 'Durability'], 'efficiency': config[p + 'Efficiency'],
                       'minWind': config[p + 'MinWind'], 'maxWind': config[p + 'MaxWind']}
    else: print('battery or rotor without stats (add it to build-data.py):', key)

# wind rotors by output: IC2 scales a rotor's output by its efficiency, read from the config defaults
config_java = (ROOT / 'src/main/java/com/ic2additions/util/config/IC2AConfig.java').read_text()
efficiency = {f'{n}_rotor': float(v) for n, v in
              re.findall(r'(\w+)RotorEfficiency\s*=\s*config\.getFloat\([^,]+,\s*C11,\s*([\d.]+)F', config_java)}
for key, it in items.items():
    if it.get('cat') != 'rotors': continue
    it['order'] = efficiency[key.split(':')[1]]
print('rotor efficiency:', efficiency)

# ores follow the processing stage (data/ore-order.json): dusts, crushed, purified, crystallized. The earlier stages share
# one block; the crystals start a new row, so they stay together
ore_stages = json.load(open(WIKI / 'data/ore-order.json'))
ores = sorted((k for k, it in items.items() if it.get('cat') == 'ores'), key=lambda k: items[k]['name'])
seen_stages = set()
for key in ores:
    words = key.split(':')[1].split('_')
    stage = next((n for n, s in enumerate(ore_stages) if s in words), len(ore_stages))
    if stage == len(ore_stages): print('ore with no known stage (listed last):', key)
    items[key]['order'] = stage
    block = 'crystals' if 'crystallized' in words else 'other'
    if block not in seen_stages: items[key]['rowStart'] = True; seen_stages.add(block)
# refined materials close the Components section, in their own rows: ingots, then plates, then the rest
materials = sorted((k for k, it in items.items() if it.get('cat') == 'materials'), key=lambda k: items[k]['name'])
seen_groups = set()
for key in materials:
    words = items[key]['name'].lower().split()     # in-game name: gold_250 is called "Gold-250 Ingot"
    group = 0 if 'ingot' in words else 1 if 'plate' in words else 2
    items[key].update(cat='components', order=10 + group)
    if group not in seen_groups: items[key]['rowStart'] = True; seen_groups.add(group)
# IC2 items the Items page lists next to this mod's own, e.g. uranium rods, which the mod takes from IC2
borrowed = json.load(open(WIKI / 'data/borrowed-items.json'))
for key, b in borrowed.items():
    assert key in items, f'borrowed item missing from the game export: {key}'
    items[key]['cat'] = b['section']
def rod_name(key):                     # name the rod orderings match on
    return borrowed[key]['sortAs'] if key in borrowed else key.split(':')[1]

# fuel rods (data/fuel-order.json): per element a row of single, dual, quad, then the same element's Gold-250 row;
# then any other rods
fuel_order = json.load(open(WIKI / 'data/fuel-order.json'))
item_init = (ROOT / 'src/main/java/com/ic2additions/init/ItemInit.java').read_text()
pellets = {n: (int(t.replace('_', '')), float(v)) for n, t, v in
           re.findall(r'new ItemCustomRTGPellet\("(\w+)",\s*\d+,\s*\d+,\s*([\d_]+),\s*([\d.]+)\)', item_init)}
pellet_eu = {n: eu for n, (ticks, eu) in pellets.items()}
for key, it in items.items():           # lifetime in game ticks and EU/t, for the item pages
    name = key.split(':')[1]
    if key.startswith('ic2additions:') and name in pellets: it['pellet'] = {'ticks': pellets[name][0], 'eu': pellets[name][1]}
placed = {}                                   # registry name -> (order, row id)
for e, element in enumerate(fuel_order['elements']):
    for gold, pattern in enumerate([('%s_fuel_rod', '%s_double_fuel_rod', '%s_quad_fuel_rod'),
                                    ('gold250_%s_rod', 'gold250_%s_dual_rod', 'gold250_%s_quad_rod')]):
        for size, p in enumerate(pattern):
            placed[p % element] = (e * 100 + gold * 10 + size, (element, gold))
for r, row in enumerate(fuel_order['otherRods']):
    for pos, name in enumerate(row): placed[name] = (10000 + r * 10 + pos, ('other', r))
# RTG pellets have their own section, sorted by the EU/t each gives
for n, name in enumerate(sorted(pellet_eu, key=pellet_eu.get)):
    for key, it in items.items():
        if key.split(':')[1] == name and it.get('cat') == 'fuel': it.update(cat='pellets', order=n)
# single (breeder) rods get their own section, one row per element
breeder_pos = {name: (r, pos) for r, row in enumerate(fuel_order['breederRods']) for pos, name in enumerate(row)}
started = set()
for key, it in sorted(((k, i) for k, i in items.items() if k.split(':')[1] in breeder_pos and i.get('cat') == 'fuel'),
                      key=lambda kv: breeder_pos[kv[0].split(':')[1]]):
    r, pos = breeder_pos[key.split(':')[1]]
    it.update(cat='breeder', order=r * 10 + pos)
    if r not in started: it['rowStart'] = True; started.add(r)
fuel = sorted((k for k, it in items.items() if it.get('cat') == 'fuel'),
              key=lambda k: (placed.get(rod_name(k), (30000,))[0], k))
last_row = None
for key in fuel:
    name = rod_name(key)
    if name not in placed: print('fuel item not in data/fuel-order.json (listed last):', key)
    order, row = placed.get(name, (30000, ('unknown',)))
    items[key]['order'] = order
    if row != last_row: items[key]['rowStart'] = True; last_row = row
# depleted rods mirror the fuel rods: same element order, one row each of single, dual, quad
spent = {}
for e, element in enumerate(fuel_order['elements']):
    for size, pattern in enumerate(('depleted_%s', 'depleted_dual_%s', 'depleted_quad_%s')):
        spent[pattern % element] = (e, size)
started = set()
depleted = sorted((k for k, it in items.items() if it.get('cat') == 'depleted'),
                  key=lambda k: (spent.get(rod_name(k), (99, 0)), k))
for key in depleted:
    name = rod_name(key)
    if name not in spent: print('depleted rod with unknown element (listed last):', key)
    element, size = spent.get(name, (99, 0))
    items[key]['order'] = element * 10 + size
    if element not in started: items[key]['rowStart'] = True; started.add(element)
# nuclear fuels follow the fuel rods' element order
for key, it in items.items():
    if it.get('cat') != 'nuclear_fuels': continue
    element = rod_name(key).removesuffix('_fuel')
    it['order'] = fuel_order['elements'].index(element) if element in fuel_order['elements'] else len(fuel_order['elements'])

# nuclear: data/nuclear-order.json lists the rows
nuclear_pos = {n: (r, c) for r, row in enumerate(json.load(open(WIKI / 'data/nuclear-order.json'))) for c, n in enumerate(row)}
started = set()
for key in sorted((k for k, it in items.items() if it.get('cat') == 'nuclear'),
                  key=lambda k: nuclear_pos.get(k.split(':')[1], (999, 0))):
    name = key.split(':')[1]
    if name not in nuclear_pos: print('nuclear item not in data/nuclear-order.json (listed last):', key)
    r, c = nuclear_pos.get(name, (999, 0))
    items[key]['order'] = r * 10 + c
    if r not in started: items[key]['rowStart'] = True; started.add(r)
item_categories = json.load(open(WIKI / 'data/item-categories.json'))
unknown = {it['cat'] for it in items.values() if 'cat' in it} - {c['id'] for c in item_categories}
assert not unknown, f'unknown item sections: {unknown}'

# ---------- fluids: still textures from the mod, the IC2 jar or the Minecraft jar ----------
IC2 = zipfile.ZipFile(ROOT / 'industrialcraft-2-2.8.221-ex112-dev.jar')
MC = zipfile.ZipFile(glob.glob(os.path.expanduser('~/.gradle/caches/minecraft/net/minecraft/minecraft/1.12.2/minecraft-1.12.2.jar'))[0])
TINT = {'water': (63, 118, 228)}
icon_dir = WIKI / 'public/assets/icons'; icon_dir.mkdir(parents=True, exist_ok=True)
fluids = {}
for name, f in export['fluids'].items():
    img = None
    if f.get('still'):
        ns, _, rel = f['still'].partition(':')
        try:
            if ns == 'ic2additions': img = Image.open(RES / 'textures' / (rel + '.png'))
            elif ns == 'ic2': img = Image.open(io.BytesIO(IC2.read(f'assets/ic2/textures/{rel}.png')))
            elif ns == 'minecraft': img = Image.open(io.BytesIO(MC.read(f'assets/minecraft/textures/{rel}.png')))
        except (FileNotFoundError, KeyError): img = None
    entry = {'name': f['name'], 'icon': None}
    if img is not None:
        img = img.convert('RGBA')
        if img.height > img.width: img = img.crop((0, 0, img.width, img.width))   # first animation frame
        if name in TINT:
            t = TINT[name]; px = img.load()
            for y in range(img.height):
                for x in range(img.width):
                    r, g, b, a = px[x, y]; px[x, y] = (r * t[0] // 255, g * t[1] // 255, b * t[2] // 255, a)
        img.save(icon_dir / f'fluid_{name}.png'); entry['icon'] = f'assets/icons/fluid_{name}.png'
    fluids[name] = entry

# ---------- multiblock structures for the 3D viewer ----------
FACES = ('east', 'west', 'up', 'down', 'south', 'north')
block_dir = WIKI / 'public/assets/blocks3d'; block_dir.mkdir(parents=True, exist_ok=True)

def save_texture(ref):
    """copies one block texture ("mod:blocks/name") into the site and returns its path"""
    ns, _, rel = ref.partition(':')
    img = Image.open(io.BytesIO(IC2.read(f'assets/ic2/textures/{rel}.png'))) if ns == 'ic2' else Image.open(RES / 'textures' / (rel + '.png'))
    file = f'{ns}_{rel.split("blocks/")[1].replace("/", "_")}.png'
    img = img.convert('RGBA')
    img.crop((0, 0, img.width, img.width)).save(block_dir / file)     # first frame if animated
    return f'assets/blocks3d/{file}'

def mod_faces(model):
    """the six textures of one of the mod's full-cube block models"""
    textures = json.load(open(RES / f'models/block/{model}.json'))['textures']
    return [save_texture(textures.get(face, textures.get('all'))) for face in FACES]

# every block a multiblock can contain: item key and block model (or one IC2 texture on all sides)
BLOCKS = {
    'casing': ('ic2:resource:13', 'ic2:blocks/resource/advanced_machine'),
    'glass': ('ic2:glass:0', 'ic2:blocks/reinforced_glass'),
    'fluid': ('ic2additions:te:66', 'universal_fluid_channel'),
    'energy': ('ic2additions:te:67', 'universal_energy_channel'),
    'acceptor': ('ic2additions:te:68', 'universal_plasma_acceptor'),
    'cable': ('ic2additions:te:69', 'fusion_reactor_pe_cable'),
    'turbine': ('ic2additions:te:63', 'steam_turbine'),
    'boiler': ('ic2additions:te:62', 'boiler_hatch'),
    'forge': ('ic2additions:te:61', 'pe_forge'),
    'fusion': ('ic2additions:te:60', 'fusion_reactor_hatch'),
    'tower': ('ic2additions:te:64', 'deuterium_hatch'),
    'heater': ('ic2additions:te:65', 'plasma_heater_hatch'),
    'exchanger': ('ic2additions:heat_exchanger:0', 'heat_exchanger'),
    'water_boiler': ('ic2additions:water_boiler:0', 'water_boiler'),
    'fabricator': ('ic2additions:plasma_fabricator:0', 'plasma_fabricator'),
    'filter': ('ic2additions:deuterium_filter:0', 'deuterium_filter'),
    'iridium_coil': ('ic2additions:iridium_coil:0', 'iridum_coil'),
    'fusion_coil': ('ic2additions:fusion_reactor_coil:0', 'fusion_reactor_coil'),
    'ring': ('ic2additions:magnetic_ring:0', 'magnetic_ring'),
}
# what each name in a hatch's charToBlock() is
JAVA_BLOCKS = {'TesRegistry.universal_fluid_channel': 'fluid', 'TesRegistry.universal_energy_channel': 'energy',
               'TesRegistry.universal_plasma_acceptor': 'acceptor', 'TesRegistry.fusion_reactor_pe_cable': 'cable',
               '"ic2:resource"': 'casing', '"ic2:glass"': 'glass', 'BlockInit.HEAT_EXCHANGER': 'exchanger',
               'BlockInit.WATER_BOILER': 'water_boiler', 'BlockInit.PLASMA_FABRICATOR': 'fabricator',
               'BlockInit.DEUTERIUM_FILTER': 'filter', 'BlockInit.IRIDIUM_COIL': 'iridium_coil',
               'BlockInit.FUSION_REACTOR_COIL': 'fusion_coil', 'BlockInit.MAGNETIC_RING': 'ring'}

def hatch_java(file):
    return (ROOT / 'src/main/java/com/ic2additions/tilentity' / file).read_text()

def read_structure(file, hatch, open_spots=None):
    """STRUCTURE of a hatch class as layers[height][depth] (front row first) plus what each letter is.
    `s` is a spot the game does not check. `open_spots` is for the letter F where either of two blocks fits:
    (the two blocks, function (y, z, x) -> the one the guide uses)."""
    java = hatch_java(file)
    body = re.search(r'String\[\]\[\] STRUCTURE = \{(.*?)\n\s*\};', java, re.S)[1]
    body = re.sub(r'//.*', '', body)
    layers = [re.findall(r'"([^"]*)"', layer) for layer in re.findall(r'\{([^{}]*)\}', body)]
    assert layers and all(len({len(row) for row in layer}) == 1 and len(layer) == len(layers[0]) for layer in layers), f'{file}: uneven STRUCTURE'
    chars = re.search(r'Block charToBlock\(char c\) \{(.*?)default', java, re.S)
    names = {}
    if chars:
        for letter, expr in re.findall(r"case '(\w)':\s*return ([^;]+);", chars[1]):
            found = [kind for text, kind in JAVA_BLOCKS.items() if text in expr]
            assert len(found) == 1, f'{file}: unknown block for {letter}: {expr}'
            names[letter] = found[0]
    names['H'] = hatch
    if 'casing' in names.values(): assert re.search(r'(ADVANCED_MACHINE_META|AMC_META)\s*=\s*13;', java), f'{file}: the casing changed'
    alternative = {}
    if open_spots:
        pair, choose = open_spots
        layers = [[list(row) for row in layer] for layer in layers]
        for y, layer in enumerate(layers):
            for z, row in enumerate(layer):
                for x, c in enumerate(row):
                    if c != 'F': continue
                    used = choose(y, z, x)
                    row[x] = letter = {'fluid': 'f', 'energy': 'e', 'cable': 'p'}[used]
                    names[letter] = used; alternative[letter] = BLOCKS[next(k for k in pair if k != used)][0]
        layers = [[''.join(row) for row in layer] for layer in layers]
    used = {c for layer in layers for row in layer for c in row} - {'s'}
    assert used <= set(names), f'{file}: letters without a block: {used - set(names)}'
    legend = {}
    for letter in sorted(used):
        key, model = BLOCKS[names[letter]]
        assert items[key]['icon'], key
        legend[letter] = {'key': key, 'faces': [save_texture(model)] * 6 if ':' in model else mod_faces(model)}
        if letter in alternative: legend[letter]['or'] = alternative[letter]
    return {'layers': layers, 'legend': legend}

def java_number(file, constant):
    found = re.search(rf'\b{constant}\s*=\s*([\d_.]+)', hatch_java(file))
    assert found, f'{file}: no constant {constant}'
    value = float(found[1].replace('_', ''))
    return int(value) if value == int(value) else value

TURBINE, BOILER = 'steam_turbine/TileEntitySteamTurbineHatch.java', 'boiler_pe/TileEntityBoilerHatch.java'
TOWER, HEATER = 'TileEntityDeuteriumTowerHatch.java', 'TileEntityPlasmaHeaterHatch.java'
FORGE, FUSION = 'forge_pe/TileEntityPlasmaForgeHatch.java', 'fusion_reactor/TileEntityFusionReactorHatch.java'

def numbers(file, **constants):
    return {name: java_number(file, constant) for name, constant in constants.items()}

def read_plasma():
    """the one plasma fluid, from FluidInit.java, and the sheathing it needs"""
    java = (ROOT / 'src/main/java/com/ic2additions/init/FluidInit.java').read_text()
    block = re.search(r'PLASMA_FLUID = new FluidPlasma\((.*?)\);', java, re.S)[1]
    values = {name: int(v) for name, v in re.findall(r'/\*(\w+)\*/\s*(\d+)', block)}
    sheathing = (ROOT / 'src/main/java/com/ic2additions/objects/items/ItemSheathing.java').read_text()
    return {**values, 'sheathing': 'ic2additions:sheathing_1:0', 'sheathingDurability': int(re.search(r'MAX_DURABILITY = (\d+)', sheathing)[1])}

plasma = read_plasma()
reactor_pe = plasma['peOutputPerTick']
boiler_power = numbers(BOILER, water='WATER_PER_TICK', steam='STEAM_PER_TICK', pe='PE_PER_TICK', peStore='MAX_PE_STORAGE', tank='TANK_CAPACITY')
heater_power = numbers(HEATER, euPerTick='DEFAULT_EU_PER_TICK', ticks='DEFAULT_OPERATION_LENGTH', tank='TANK_CAPACITY')
heater_recipe = export['recipes']['plasma_heater_hatch'][0]
heater_power.update(inputs=heater_recipe['fluidInputs'], output=heater_recipe['fluidOutputs'][0])
fusion_power = {**numbers(FUSION, ignition='DEFAULT_IGNITION_EU', plasmaPerTick='PLASMA_PER_TICK', tank='TANK_CAPACITY',
                          maxTemp='MAX_CORE_TEMP', wearEvery='SHEATHING_DAMAGE_TICK_INTERVAL'), **plasma}

# no exported recipe uses the turbine's steam, so its icon is made from the mod's texture here
if 'ultraheated_steam' not in fluids:
    still = Image.open(RES / 'textures/blocks/fluids/ultraheated_steam_still.png').convert('RGBA')
    still.crop((0, 0, still.width, still.width)).save(icon_dir / 'fluid_ultraheated_steam.png')
    name = re.search(r'^fluid\.ultraheated_steam=(.+)$', (RES / 'lang/en_us.lang').read_text(), re.M)[1]
    fluids['ultraheated_steam'] = {'name': name.strip(), 'icon': 'assets/icons/fluid_ultraheated_steam.png'}

FACING = 'Stand in front of that face when you place it, so it faces you and the rest of the structure is behind it.'
SKIPPED = 'Build the shape below. Spots with no block in the model are not checked by the game.'
def check_step(name): return f'Right-click the {name}. It opens its screen when the structure is right, and says the structure is invalid when it is not.'
PE_LINE = 'Run Fusion Reactor PE Cable from a running Fusion Reactor to'

structures = {
    'steam_turbine': {**read_structure(TURBINE, 'turbine'), 'power': {
        'kind': 'turbine', 'fluid': 'ultraheated_steam',
        **numbers(TURBINE, steamPerTick='STEAM_PER_TICK', euPerTick='EU_PRODUCTION', tank='TANK_CAPACITY', buffer='MAX_STORAGE'),
        'outputTier': java_number('TileEntityUniversalEnergyChannel.java', 'SOURCE_TIER'), 'boiler': boiler_power, 'reactorPe': reactor_pe},
        'steps': [
            'Build the shape below: 3 wide, 3 tall and 5 deep, with no empty spaces.',
            f'Put the Steam Turbine in the middle of the front face. {FACING}',
            'The two Universal Fluid Channels go on the left and right sides of the middle layer, halfway back. Pipe Ultraheated Steam into a Universal Fluid Channel.',
            'The Universal Energy Channel goes in the middle of the back face. Take the power out there.',
            check_step('Steam Turbine')]},
    'boiler_hatch': {**read_structure(BOILER, 'boiler'), 'power': {'kind': 'boiler', **boiler_power, 'reactorPe': reactor_pe,
        'turbineSteam': java_number(TURBINE, 'STEAM_PER_TICK')},
        'steps': [SKIPPED,
            f'Put the Boiler Hatch in the middle of the front face, on the middle layer. {FACING}',
            'Heat Exchangers, Water Boilers and Universal Plasma Acceptors go inside, so build from the bottom layer up.',
            'The six Universal Fluid Channels are on the left and right sides of the middle layer. Pipe water in and take the Ultraheated Steam out through them.',
            f'{PE_LINE} the PE Cable in the middle of the back face.',
            check_step('Boiler Hatch')]},
    'deuterium_hatch': {**read_structure(TOWER, 'tower', (('fluid', 'energy'), lambda y, z, x: 'energy' if x == 1 else 'fluid')), 'power': {'kind': 'tower',
        **numbers(TOWER, euPerTick='DEFAULT_EU_PER_TICK', ticks='DEFAULT_OPERATION_LENGTH', water='HEAVY_WATER_PER_OPERATION', heavy='DEUTERIUM_PER_OPERATION', tank='TANK_CAPACITY')},
        'steps': [SKIPPED,
            f'Put the Deuterium Hatch in the middle of the front face, on the third layer from the bottom. {FACING}',
            'The Deuterium Filters form a column up the middle of the tower.',
            'Three spots on the hatch’s layer take either channel. The guide puts Universal Fluid Channels left and right, and a Universal Energy Channel at the back.',
            'Pipe water into a Fluid Channel, take Heavy Water out of one, and connect EU to the Energy Channel.',
            check_step('Deuterium Hatch')]},
    'plasma_heater_hatch': {**read_structure(HEATER, 'heater', (('fluid', 'energy'), lambda y, z, x: 'fluid')), 'power': {'kind': 'heater', **heater_power,
        'reactorPlasma': fusion_power['plasmaPerTick']},
        'steps': [SKIPPED,
            f'Put the Plasma Heater Hatch in the middle of the front face, on the middle layer. {FACING}',
            'Iridium Coils fill the inside of the body, so build from the bottom layer up. A narrow tail sticks out at the back.',
            'Four fixed Universal Energy Channels surround the hatch. Connect EU to them.',
            'The other 13 channel spots take a Universal Fluid Channel or a Universal Energy Channel. The guide uses Fluid Channels.',
            'Pipe Deuterium and Tritium in and take the plasma out. The heater has two input tanks and either fluid can fill either one, so supply both evenly: if one fluid fills both tanks, the other cannot get in.',
            check_step('Plasma Heater Hatch')]},
    'pe_forge': {**read_structure(FORGE, 'forge'), 'power': {'kind': 'forge', **numbers(FORGE, peStore='MAX_PE_STORAGE', tank='TANK_CAPACITY'), 'reactorPe': reactor_pe},
        'steps': [SKIPPED,
            f'Put the Plasma Forge in the middle of the front face, on the middle layer. {FACING}',
            'Plasma Fabricators go in the centre with Universal Plasma Acceptors around them, so build from the bottom layer up.',
            f'{PE_LINE} one of the three PE Cables: left, right or back on the middle layer.',
            check_step('Plasma Forge')]},
    'fusion_reactor_hatch': {**read_structure(FUSION, 'fusion', (('fluid', 'cable'), lambda y, z, x: 'fluid' if x in (0, 10) else 'cable')), 'power': {'kind': 'fusion', **fusion_power,
        'boilerPe': boiler_power['pe']},
        'steps': [SKIPPED,
            f'Put the Fusion Reactor Hatch in the middle of the front face, on the middle layer. {FACING}',
            'Build from the bottom layer up: the Fusion Reactor Coils and Magnetic Rings are inside the shell. The layer buttons show where each one goes.',
            'Nine spots take a Universal Fluid Channel or a Fusion Reactor PE Cable. The guide puts Fluid Channels on the left and right and PE Cables at the back.',
            'Pipe plasma and Coolant into Fluid Channels, take Hot Coolant out of one, and connect your PE users to the PE Cables.',
            'The Universal Energy Channel goes in the middle of the top. Feed the ignition energy into it.',
            'Before starting: put Fusion Reactor Sheathing D-T in its slot and make sure plasma and Coolant are flowing. Starting without the sheathing, or running out of Coolant, makes the reactor explode.',
            'Right-click the hatch and press the start button on its screen.']},
}

# ---------- machines ----------
machines = []
for m in machines_def:
    m = dict(m); m['recipes'] = export['recipes'].get(m['id'], [])
    machines.append(m)

# ---------- crafting ----------
# the mod's own crafting, then the other crafting behind what the mod uses (IC2's recipes, and the mod's recipes for IC2 items)
crafting = export['crafting'] + export['needed']['crafting']

# ---------- the mod's recipes for IC2's own machines ----------
# The export only has crafting and the mod's machines, so these are read from Recipes.java.
IC2_HELPERS = {'addCanningRecipe': ('canner', 2), 'addMaceratorRecipe': ('macerator', 1), 'addRollingRecipe': ('metal_former_rolling', 1),
               'addCompressorsRecipe': ('compressor', 1), 'addMinCentrifugeRecipe': ('thermal_centrifuge', 1), 'addAdvOreWashingRecipe': ('ore_washer', 1),
               'addMedCentrifugeRecipe': ('thermal_centrifuge', 1), 'addAdvCentrifugeRecipe': ('thermal_centrifuge', 1)}
# IC2 items Recipes.java refers to through a variable, checked against the name in the export
IC2_VARIABLES = {'fuel_rod': ('ic2:crafting:9', 'Fuel Rod (Empty)'), 'mox': ('ic2:nuclear:4', 'MOX Nuclear Fuel'),
                 'lithium': ('ic2:dust:11', 'Lithium Dust'), 'uranium_235': ('ic2:nuclear:1', 'Uranium 235'), 'uranium_238': ('ic2:nuclear:2', 'Uranium 238'),
                 'small_lead': ('ic2:dust:23', 'Tiny Pile of Lead Dust'), 'stone': ('ic2:dust:15', 'Stone Dust')}

def split_args(text):
    """the top-level comma separated parts of a Java argument list"""
    parts, depth, current = [], 0, ''
    for ch in text:
        depth += ch == '('; depth -= ch == ')'
        if ch == ',' and depth == 0: parts.append(current.strip()); current = ''
        else: current += ch
    return parts + [current.strip()]

def read_ic2_recipes():
    registry = dict(re.findall(r'\b([A-Z][A-Z0-9_]+)\s*=\s*register\(new \w+(?:<[^>]*>)?\(\s*"(\w+)"', item_init))
    java = (ROOT / 'src/main/java/com/ic2additions/recipes/Recipes.java').read_text()
    blocks = dict(re.findall(r'\b([A-Z][A-Z0-9_]+)\s*=\s*new \w+\(\s*"(\w+)"', (ROOT / 'src/main/java/com/ic2additions/init/BlockInit.java').read_text()))
    def stack(expr):
        wrapped = re.fullmatch(r'input\.forStack\((.*)\)', expr)
        if wrapped:
            args = split_args(wrapped[1])
            found = stack(args[0])
            return {**found, 'count': int(args[1])} if len(args) > 1 else found
        made = re.fullmatch(r'new ItemStack\((ItemInit|BlockInit|Blocks)\.(\w+)(?:,\s*(\d+))?\)', expr)
        if made:
            owner, name, count = made.groups()
            key = f'ic2additions:{registry[name]}:0' if owner == 'ItemInit' else f'ic2additions:{blocks[name]}:0' if owner == 'BlockInit' else f'minecraft:{name.lower()}:0'
        else:
            key, count = IC2_VARIABLES[expr][0], None
        assert key in items, f'Recipes.java uses an item the site does not know: {expr} ({key})'
        return {'key': key, 'count': int(count or 1)}
    # some recipes carry a setting: the water an ore wash uses, or the heat a thermal centrifuge needs
    settings = {var: {key: int(value)} for var, key, value in re.findall(r'(nbt\d*)\.setInteger\("(\w+)",\s*(\d+)\)', java)}
    found = []
    for line in java.splitlines():
        call = re.match(r'\s*(add\w+)\((.*)\);', line)
        if not call or call[1] not in IC2_HELPERS: continue
        machine, n_inputs = IC2_HELPERS[call[1]]
        args = split_args(call[2])
        extra = settings[args.pop()] if re.fullmatch(r'nbt\d*', args[-1]) else {}
        try:
            found.append({'machine': machine, 'inputs': [stack(a) for a in args[:n_inputs]], 'outputs': [stack(a) for a in args[n_inputs:]], **extra})
        except KeyError as e:
            sys.exit(f'Recipes.java: cannot read this IC2 machine recipe ({e}): {line.strip()}')
    return found

# ---------- where ores are found (WorldOreGen.java) ----------
def read_ore_gen():
    java = (ROOT / 'src/main/java/com/ic2additions/world/gen/WorldOreGen.java').read_text()
    block_names = dict(re.findall(r'\b([A-Z][A-Z0-9_]+)\s*=\s*new \w+\(\s*"(\w+)"', (ROOT / 'src/main/java/com/ic2additions/init/BlockInit.java').read_text()))
    return {f'ic2additions:{block_names[b]}:0': {'minY': int(lo), 'maxY': int(hi) - 1, 'maxVein': int(size), 'tries': int(tries)}
            for b, lo, hi, size, tries in re.findall(r'generateOre\(BlockInit\.(\w+)\.getDefaultState\(\)[^;]*?,\s*(\d+),\s*(\d+),\s*random\.nextInt\((\d+)\)\+1,\s*(\d+)\);', java)}

# ---------- reactor cost tree ----------
# Fuel rods the export did not walk get their recipes added here.
# ---------- IC2's machines that have recipe pages ----------
# id -> title, the machine's own item (rendered by the export), what it does
IC2_MACHINES = {
    'canner': ('Canning Machine', 'ic2:te:49', 'Fills a container with something. These recipes work in the Solid Canning Machine, and in the Fluid/Solid Canning Machine in its mode for canning solids.'),
    'macerator': ('Macerator', 'ic2:te:47', 'Grinds items down.'),
    'compressor': ('Compressor', 'ic2:te:43', 'Presses items together.'),
    'extractor': ('Extractor', 'ic2:te:45', 'Draws materials out of items.'),
    'metal_former_rolling': ('Metal Former (rolling)', 'ic2:te:55', 'The Metal Former in its rolling mode.'),
    'metal_former_cutting': ('Metal Former (cutting)', 'ic2:te:55', 'The Metal Former in its cutting mode.'),
    'metal_former_extruding': ('Metal Former (extruding)', 'ic2:te:55', 'The Metal Former in its extruding mode.'),
    'thermal_centrifuge': ('Thermal Centrifuge', 'ic2:te:52', 'Separates items by spinning them while hot.'),
    'ore_washer': ('Ore Washing Plant', 'ic2:te:56', 'Washes crushed ore with water.'),
    'block_cutter': ('Block Cutting Machine', 'ic2:te:51', 'Cuts blocks into plates.'),
    'blast_furnace': ('Blast Furnace', 'ic2:te:50', 'Refines metal into steel.'),
    'furnace': ('Furnace', 'minecraft:furnace:0', 'Smelting. These recipes also work in IndustrialCraft 2\'s Iron Furnace and Electric Furnace.'),
}
for key in [m[1] for m in IC2_MACHINES.values()] + ['minecraft:crafting_table:0']:
    assert key in items and items[key]['icon'], f'the export has no icon for {key}; check the machine ids'

mod_ic2 = read_ic2_recipes()
# The export has every IC2 machine recipe behind what the mod uses; Recipes.java says which of them the mod added.
signature = lambda r: (r['machine'], tuple(sorted(i['key'] for i in r['inputs'])), tuple(sorted(o['key'] for o in r['outputs'])))
added = {signature(r) for r in mod_ic2}
ic2_recipes = [{**r, 'added': True} if signature(r) in added else r for r in export['needed']['machines']]
unexported = [r for r in mod_ic2 if signature(r) not in {signature(x) for x in ic2_recipes}]
if unexported:
    print('in Recipes.java but not in the export (added from the Java; run `npm run export`):', [r['outputs'][0]['key'] for r in unexported])
    ic2_recipes += [{**r, 'added': True} for r in unexported]
assert not {r['machine'] for r in ic2_recipes} - set(IC2_MACHINES), 'a recipe uses an IC2 machine that has no entry in IC2_MACHINES'
# the cost tree can use the canner and macerator ones
from_java = {r['outputs'][0]['key']: (r['machine'], [i['key'] for i in r['inputs']]) for r in mod_ic2 if r['machine'] in ('canner', 'macerator')}

reactor = dict(export['reactor'])
raw_listed = {line.split('#')[0].strip() for line in (WIKI / 'data/reactor-base.txt').read_text().splitlines()} - {''}
covered = {r['output']['key'] for r in reactor['recipes']} | set(reactor['base'])
added, base = [], set(reactor['base'])

def way_to_make(key):
    def recipe(kind, inputs, count=1, **extra):
        return {'type': kind, 'output': {'key': key, 'count': count}, 'inputs': inputs, **extra}
    if key in from_java:
        kind, inputs = from_java[key]
        return recipe(kind, [{'key': k, 'count': 1} for k in inputs])
    crafts = [c for c in export['crafting'] if c['output']['key'] == key]
    if crafts:
        c = crafts[0]
        shape = {'width': c['width'], 'height': c['height']} if c['type'] == 'shaped' else {}
        return recipe(c['type'], [cell and {'key': cell['key'], 'count': 1} for cell in c['cells']], c['output']['count'], **shape)
    for machine, found in export['recipes'].items():
        for r in found:
            out = next((o for o in r['outputs'] if o['key'] == key), None)
            if out: return recipe(machine, r['inputs'], out['count'], fluidInputs=r['fluidInputs'])
    return None

queue = sorted(k for k, it in items.items() if k.startswith('ic2additions:') and it.get('cat') in ('fuel', 'breeder'))
while queue:
    key = queue.pop(0)
    if key in covered: continue
    covered.add(key)
    way = None if key in raw_listed else way_to_make(key)
    if way is None:
        base.add(key); continue
    added.append(way)
    queue += [i['key'] for i in way['inputs'] if i]
reactor.update(recipes=reactor['recipes'] + added, base=sorted(base))
print(f'reactor cost tree: {len(added)} recipes added to the export, new raw materials:',
      [items[k]['name'] for k in sorted(base - set(export['reactor']['base']))])

# ---------- materials for the multiblock build guides ----------
# One way per item, down to raw materials: Minecraft items, IC2's plain ingots and data/reactor-base.txt end the walk.
# Chosen like the reactor planner's cost list: a way using only raw materials, else the crafting table, IC2's machines,
# then the mod's. Forge Hammer and Cutter recipes are left out.
TOOLS = ('ic2:forge_hammer:0', 'ic2:cutter:0')
MACHINE_ORDER = ['crafting', 'macerator', 'metal_former_rolling', 'metal_former_extruding', 'metal_former_cutting', 'compressor',
                 'extractor', 'canner', 'furnace', 'blast_furnace', 'block_cutter', 'thermal_centrifuge', 'ore_washer', 'advanced_assembler']

def is_raw(key):
    return key.startswith('minecraft:') or key in raw_listed or (key.startswith('ic2:ingot:') and key != 'ic2:ingot:0')   # 0 is Mixed Metal

def all_ways(key):
    for c in crafting:
        if c['output']['key'] != key: continue
        yield 'crafting', {'type': c['type'], 'output': {'key': key, 'count': c['output']['count']},
                           'inputs': [cell and {'key': cell['key'], 'count': 1} for cell in c['cells']]}
    for r in ic2_recipes:
        for o in r['outputs']:
            if o['key'] == key: yield r['machine'], {'type': r['machine'], 'output': o, 'inputs': r['inputs']}
    for machine, found in export['recipes'].items():
        for r in found:
            for o in r['outputs']:
                if o['key'] == key: yield machine, {'type': machine, 'output': {'key': key, 'count': o['count']}, 'inputs': r['inputs'], 'fluidInputs': r['fluidInputs']}

def material_tree(blocks):
    chosen, raw, dead = {}, set(), set()
    def resolve(key, path):
        if key in chosen or key in raw: return True
        if is_raw(key): raw.add(key); return True
        found = [(kind, r) for kind, r in all_ways(key) if not any(i and i['key'] in TOOLS for i in r['inputs'])]
        if not found: raw.add(key); return True
        def rank(way):
            kind, r = way
            return (not all(is_raw(i['key']) for i in r['inputs'] if i), MACHINE_ORDER.index(kind) if kind in MACHINE_ORDER else len(MACHINE_ORDER))
        for kind, r in sorted(found, key=rank):
            needs = [i['key'] for i in r['inputs'] if i]
            if any(k == key or k in path for k in needs): continue          # would need itself
            if all(resolve(k, path | {key}) for k in needs): chosen[key] = r; return True
        return False
    for key in blocks:
        assert resolve(key, frozenset()), f'no way to make {items[key]["name"]} without going in circles'
    return {'recipes': list(chosen.values()), 'raw': sorted(raw)}

ALLOY = 'ic2:crafting:3'
melted = next(r for kind, r in all_ways(ALLOY) if kind == 'alloy_melter')
for name, structure in structures.items():
    structure.update(material_tree([b['key'] for b in structure['legend'].values()]))
    if any(r['output']['key'] == ALLOY for r in structure['recipes']):
        # the page can switch Advanced Alloy to the mod's Alloy Melter; add whatever that way needs on top
        extra = material_tree([i['key'] for i in melted['inputs']])
        have = {r['output']['key'] for r in structure['recipes']}
        structure['recipes'] += [r for r in extra['recipes'] if r['output']['key'] not in have]
        structure['raw'] = sorted(set(structure['raw']) | set(extra['raw']))
        structure['alloyMelter'] = melted
    print(name, 'materials end at:', [items[k]['name'] for k in structure['raw']])

# ---------- the drills the Digital Miner takes (DigitalMinerDrills.java) ----------
def read_digital_miner():
    drills_java = hatch_java('DigitalMinerDrills.java')
    ic2_names = dict(line.split(' = ', 1) for line in IC2.read('assets/ic2/lang_ic2/en_us.properties').decode('utf-8').splitlines() if ' = ' in line)
    registry = dict(re.findall(r'\b([A-Z][A-Z0-9_]+)\s*=\s*register\(new \w+(?:<[^>]*>)?\(\s*"(\w+)"', item_init))
    drills = []
    for expr, radius, speed, eu in re.findall(r'add\((IC2Items\.getItem\("\w+"\)|new ItemStack\(ItemInit\.\w+\)),\s*(\d+),\s*([\d.]+),\s*([\d.]+)\);', drills_java):
        ic2 = re.search(r'getItem\("(\w+)"\)', expr)
        key = f'ic2:{ic2[1]}:0' if ic2 else f'ic2additions:{registry[re.search(r"ItemInit[.](\w+)", expr)[1]]}:0'
        drill = {'radius': int(radius), 'speed': float(speed), 'eu': float(eu)}
        if key in items:
            drill.update(key=key, name=items[key]['name'])
        else:
            # an IC2 drill nothing on the site is made from: no item page, so just its name and texture
            assert ic2, f'unknown drill {key}'
            img = Image.open(io.BytesIO(IC2.read(f'assets/ic2/textures/items/tool/electric/{ic2[1]}.png'))).convert('RGBA')
            img.crop((0, 0, img.width, img.width)).resize((64, 64), Image.NEAREST).save(icon_dir / f'drill_{ic2[1]}.png')
            drill.update(key=None, name=ic2_names[ic2[1]], icon=f'assets/icons/drill_{ic2[1]}.png')
        drills.append(drill)
    assert len(drills) == drills_java.count('        add('), 'a drill in DigitalMinerDrills.java was not read'
    return {'drills': drills, **numbers('TileEntityDigitalMiner.java', ticksPerOre='MINE_TICKS_PER_ORE_BASE', scanPerTick='SCAN_BUDGET_PER_TICK',
                                        scanCost='SCAN_ENERGY_COST', buffer='DEFAULT_ENERGY_STORAGE')}

digital_miner = read_digital_miner()

categories = json.load(open(WIKI / 'data/categories.json'))
bundle = {'itemCategories': item_categories, 'categories': categories, 'machines': machines, 'items': items, 'fluids': fluids, 'crafting': crafting,
          'reactor': {**reactor, 'schemes': json.load(open(WIKI / 'data/reactor-schemes.json'))},
          'ic2Recipes': ic2_recipes, 'structures': structures, 'digitalMiner': digital_miner, 'craftingIcon': items['minecraft:crafting_table:0']['icon'],
          'ic2Machines': [{'id': k, 'title': t, 'block': b, 'summary': d} for k, (t, b, d) in IC2_MACHINES.items()], 'oreGen': read_ore_gen(), 'obtainNotes': json.load(open(WIKI / 'data/obtain-notes.json'))}
(WIKI / 'src/generated/bundle.json').write_text(json.dumps(bundle, ensure_ascii=False) + '\n', encoding='utf8')
missing_icon = [k for k, v in items.items() if not v['icon']]
print(f"{len(machines)} machines, {sum(len(m['recipes']) for m in machines)} recipes, {len(items)} items, {len(crafting)} crafting recipes, "
      f"{len(fluids)} fluids ({sum(1 for f in fluids.values() if not f['icon'])} without icon), {len(missing_icon)} items without icon")

# ---------- Russian item and fluid names, from the game's own language files ----------
def lang_lines(text):
    """key=value lines of a .lang or .properties file. Lines with U+FFFD have lost their letters and are skipped."""
    out = {}
    for line in text.splitlines():
        if '=' in line and not line.startswith('#') and '�' not in line:
            k, v = line.split('=', 1)
            out[k.strip()] = v.strip()
    return out

def vanilla_lang():
    """Minecraft's English (in the game jar) and Russian (in the asset store) from Gradle's cache."""
    cache = pathlib.Path.home() / '.gradle/caches/minecraft'
    objects = json.load(open(cache / 'assets/indexes/1.12.json'))['objects']
    digest = objects['minecraft/lang/ru_ru.lang']['hash']
    stores = [cache / 'assets/objects', pathlib.Path.home() / '.local/share/PrismLauncher/assets/objects', pathlib.Path.home() / '.minecraft/assets/objects']
    found = next((s / digest[:2] / digest for s in stores if (s / digest[:2] / digest).exists()), None)
    if not found:
        raise SystemExit('Minecraft ru_ru.lang not found: run the game once in Russian')
    ru = lang_lines(found.read_text(encoding='utf8'))
    for jar in sorted(cache.rglob('*.jar')):
        with zipfile.ZipFile(jar) as z:
            if 'assets/minecraft/lang/en_us.lang' in z.namelist():
                return lang_lines(z.read('assets/minecraft/lang/en_us.lang').decode('utf8')), ru
    raise SystemExit('Minecraft jar with en_us.lang not found in the Gradle cache')

def russian_names():
    ic2 = lambda f: lang_lines(IC2.read(f'assets/ic2/lang_ic2/{f}.properties').decode('utf8').lstrip('﻿'))
    pairs = {'ic2additions': (lang_lines((RES / 'lang/en_us.lang').read_text(encoding='utf8')), lang_lines((RES / 'lang/ru_ru.lang').read_text(encoding='utf8'))),
             'ic2': (ic2('en_us'), ic2('ru_ru')), 'minecraft': vanilla_lang()}
    by_english = {}
    for mod, (en, ru) in pairs.items():
        table = by_english[mod] = {}
        for k, english in en.items():
            if k in ru and re.search('[а-яё]', ru[k], re.I):
                table.setdefault(english.strip().lower(), ru[k])
    own = json.load(open(WIKI / 'data/ru/names.json', encoding='utf8'))       # what the game files lack, by item key or fluid id
    def find(name, mod):
        for m in [mod] + [x for x in by_english if x != mod]:
            hit = by_english.get(m, {}).get(name.strip().lower())
            if hit:
                return hit
    out, missing = {'items': {}, 'fluids': {}}, []
    for kind, table in (('items', items), ('fluids', fluids)):
        for k, v in table.items():
            hit = own.get(k) or find(v['name'], k.split(':')[0] if ':' in k else 'ic2additions')
            if hit and '%' not in hit:
                out[kind][k] = hit
            else:
                missing.append((k, v['name']))
    (WIKI / 'src/generated/names-ru.json').write_text(json.dumps(out, ensure_ascii=False, indent=0) + '\n', encoding='utf8')
    print(f"Russian names: {len(out['items'])} items, {len(out['fluids'])} fluids, {len(missing)} without one")
    return missing

for key, name in russian_names():
    print(f'  no Russian name: {key}\t{name}')
