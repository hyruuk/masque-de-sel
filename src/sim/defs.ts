// All numbers of the game. Balance lives here and nowhere else.
import type { Def } from './types.ts'
type W = NonNullable<Def['weapon']>
const gun = (damage: number, range: number, cooldown: number, splash: number, shell: number, bonus: W['bonus'] = {}, ground = true, air = false, min = 0): W => ({ damage, range, cooldown, splash, shell, bonus, ground, air, min })
const building = (id: string, name: string, w: number, h: number, cost: number, time: number, hp: number, power: number, needs: string[], text: string, weapon?: W): Def =>
  ({ id, name, text, kind: 'building', tab: 'Bâtiments', cost, time, needs, hp, armor: 'pierre', sight: id === 'nef' ? 17 : weapon ? 12 : 9, radius: 0, speed: 0, w, h, power, weapon, traits: [] })
const unit = (id: string, name: string, tab: Def['tab'], from: string, needs: string[], cost: number, time: number, hp: number, armor: Def['armor'], radius: number, speed: number, sight: number, traits: string[], text: string, weapon?: W, more: Partial<Def> = {}): Def =>
  ({ id, name, text, kind: 'unit', tab, from, needs: [from, ...needs], cost, time, hp, armor, sight, radius, speed, weapon, traits, ...more })

export const DEFS: Def[] = [
  building('nef', 'Nef', 8, 5, 3000, 60, 3000, 20, [], 'Le quartier général. Perdue, plus rien ne se construit.'),
  building('condenseur', 'Condenseur', 4, 3, 300, 7, 700, 60, ['nef'], 'Tire de l’eau et de la force de l’air. Sans lui, tout ralentit.'),
  building('saline', 'Saline', 6, 4, 1100, 14, 1200, -25, ['condenseur'], 'Reçoit le sel vif. Livrée avec une Racleuse.'),
  building('dortoir', 'Dortoir', 6, 3, 400, 10, 900, -10, ['condenseur'], 'Forme l’infanterie.'),
  building('chantier', 'Chantier à voiles', 6, 4, 800, 15, 1300, -25, ['saline', 'dortoir'], 'Construit les véhicules.'),
  building('phare', 'Phare', 2, 2, 550, 12, 900, -20, ['dortoir'], 'Tour de défense, voit loin. S’éteint sans énergie.', gun(36, 520, 1.6, 40, 1300, {}, true, true)),
  building('forge', 'Forge aux os', 5, 3, 900, 18, 1200, -40, ['chantier'], 'Débloque machines lourdes et troupes d’élite.'),
  building('reliquaire', 'Reliquaire', 4, 3, 1300, 22, 1100, -60, ['forge'], 'Abrite le Masque. Le Rejeu relève tes morts.'),

  unit('pelerin', 'Pèlerins', 'Infanterie', 'dortoir', [], 60, 3, 70, 'chair', 25, 98, 7, ['board'], 'La foule : tromblon, sabre et foi.', gun(9, 260, 1.1, 0, 1500, { lourd: 0.4, pierre: 0.5 }, true, true)),
  unit('harponneur', 'Harponneurs', 'Infanterie', 'dortoir', [], 110, 4, 80, 'chair', 25, 92, 7, ['board'], 'Percent les blindages, visent aussi le ciel.', gun(26, 320, 2.4, 0, 900, { chair: 0.4, lourd: 2, leger: 1.4 }, true, true)),
  unit('fossoyeuse', 'Fossoyeuses', 'Infanterie', 'dortoir', ['chantier'], 180, 6, 90, 'chair', 25, 98, 7, ['heal'], 'Recousent les vivants, et parfois les autres.'),
  unit('veuve', 'Veuves', 'Infanterie', 'dortoir', ['forge'], 230, 6, 85, 'chair', 25, 98, 9, ['stealth'], 'Tireuses d’élite, invisibles tant qu’elles se taisent.', gun(95, 520, 3, 0, 2400, { lourd: 0.25, leger: 0.4, pierre: 0.1 })),
  unit('racleuse', 'Racleuse', 'Véhicules', 'chantier', ['saline'], 700, 10, 900, 'lourd', 105, 150, 5, ['harvest'], 'Racle le sel vif et le rapporte à la Saline.'),
  unit('skiff', 'Skiff', 'Véhicules', 'chantier', [], 220, 5, 190, 'leger', 65, 225, 9, [], 'Éclaireur à voile, passe sur la saumure.', gun(10, 300, 0.5, 0, 1500, { lourd: 0.4, pierre: 0.4 }, true, true), { hover: true }),
  unit('brulesel', 'Brûle-sel', 'Véhicules', 'chantier', [], 360, 6, 340, 'leger', 75, 146, 7, ['burn'], 'Lance-flammes : l’infanterie déteste.', gun(20, 200, 0.4, 60, 800, { chair: 1.7, lourd: 0.3, pierre: 0.8 })),
  unit('carene', 'Carène', 'Véhicules', 'chantier', [], 480, 7, 560, 'lourd', 90, 116, 7, [], 'Char blindé d’une quille retournée.', gun(50, 400, 2.6, 50, 1100, { chair: 0.7, pierre: 0.9 })),
  unit('corne', 'Corne de brume', 'Véhicules', 'chantier', ['forge'], 420, 7, 420, 'leger', 80, 122, 8, ['stun'], 'Abat ce qui vole, étourdit ce qui marche.', gun(30, 480, 1.4, 70, 1600, { chair: 0.4, lourd: 0.2, pierre: 0.1 }, true, true)),
  unit('bombarde', 'Bombarde', 'Véhicules', 'chantier', ['forge'], 650, 10, 340, 'leger', 95, 84, 7, ['siege'], 'S’ancre pour tirer très loin. Fragile de près.', gun(130, 900, 5, 110, 700, { pierre: 1.6 }, true, false, 260)),
  unit('penitent', 'Pénitent', 'Véhicules', 'chantier', ['forge'], 640, 9, 600, 'lourd', 75, 142, 7, ['rage'], 'Plus il souffre, plus il frappe.', gun(55, 110, 1.1, 40, 3000, { chair: 1.3, pierre: 1.2 })),
  unit('goeland', 'Goéland', 'Véhicules', 'chantier', ['forge'], 480, 7, 180, 'leger', 60, 300, 11, [], 'Planeur de chasse, voit tout, casse vite.', gun(16, 280, 0.7, 0, 2000, { lourd: 0.7, pierre: 0.3 }, true, true), { air: true }),
  unit('ossuaire', 'Ossuaire', 'Véhicules', 'chantier', ['forge', 'reliquaire'], 1900, 20, 2400, 'lourd', 125, 74, 8, ['feast'], 'Colosse. Les morts autour de lui le réparent.', gun(95, 430, 2.2, 95, 1100, { pierre: 1.3 })),
  // Kept last: ids are places in this list.
  unit('arche', 'Arche', 'Véhicules', 'chantier', [], 1500, 18, 1200, 'lourd', 100, 88, 8, ['settle'], 'Une petite Nef sur chenilles. Mène-la près d’un champ de sel : elle s’y déplie en Comptoir.'),
  { ...building('comptoir', 'Comptoir', 5, 4, 1500, 5, 1900, 15, [], 'Une base de plus : on bâtit autour, on y livre le sel.'), tab: '', sight: 13 },
]
export const D = Object.fromEntries(DEFS.map((d, i) => [d.id, i])) as Record<string, number>
