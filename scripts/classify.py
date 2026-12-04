"""Sorts this mod's items into wiki sections from what the game says each item is (Java class chain, armor flag, name).
Returns a section id, 'machine' or 'hidden'. Manual fixes go in data/item-category-overrides.json."""
import re

FLUID_BLOCKS = {'sulfuric_acid', 'hydrogen_peroxide', 'composite_slurry', 'plasma_fluid', 'deuterium_fluid', 'tritium_fluid', 'ultraheated_steam'}
PACKS = {'ItemAdvancedEnergyPack', 'ItemUltimateEnergyPack', 'ItemUnrealEnergyPack', 'AdvancedElectricJetpack', 'ItemEnergyShield'}
FUEL_CLASSES = {'DepletedRod', 'IsotropeBaseReactorRod', 'IsotropeBaseReactorMOX', 'ItemCustomRTGPellet', 'ItemTritiumRod'}
GENERIC = {'ItemBase', 'ItemBaseUncommon', 'ItemBaseRare', 'ItemBaseEpic', 'ItemSheathing'}


def classify(key, info, overrides):
    if key in overrides: return overrides[key]
    mod, name = key.split(':')[0], key.split(':')[1]
    if key.startswith('ic2additions:te:'): return 'machine'
    if mod != 'ic2additions' or name in FLUID_BLOCKS: return 'hidden'
    cls = info['chain'][0] if info.get('chain') else ''
    chain = set(info.get('chain') or [])

    if cls == 'BaseItemBattery': return 'batteries'    # energy crystals
    if cls == 'BaseItemWindRotor': return 'rotors'      # blades stay components
    if cls in PACKS: return 'armor'                    # energy packs and the jetpack are worn
    if info.get('isArmor'): return 'armor'
    if cls.startswith('ItemLaser') or 'Saber' in cls: return 'weapons'
    if re.search(r'Drill|Chainsaw|Vajra|MultiTool|MobExtractor', cls): return 'tools'
    if cls == 'DepletedRod': return 'depleted'
    if name.endswith('_fuel'): return 'nuclear_fuels'  # loose fuel material, not a rod
    if 'sanarium' in name and 'pellet' not in name or name in ('netherstar_uranium', 'enriched_iridium'): return 'materials'   # listed under Components
    if cls in FUEL_CLASSES or cls.startswith('ItemReactor') or re.search(r'(^|_)rod$|fuel_rod|_pellet$|pellet$', name): return 'fuel'
    if 'upgrade' in name: return 'upgrades'
    if info.get('isBlock') or cls == 'ItemBlockCable': return 'blocks'
    if cls in ('ItemBaseRadioactive', 'ItemRadioactiveHot'): return 'nuclear'
    if re.search(r'^(crystallized|crushed|purified|irradiant_purified)_|_crushed$|_dust$', name): return 'ores'
    if cls in ('ItemDangerousDrop', 'ItemHot') or re.search(r'ingot|plate|alloy|sanarium|shard|fullerite|thermosil|^gold_250$', name): return 'materials'    # shown at the end of Components (see build-data.py)
    if cls in GENERIC: return 'components'
    return 'misc'
