// Unit stats as data. Distances in ground pixels (62 per metre-like unit), speeds in pixels per second.
export interface UnitDef {
  id: string; name: string; radius: number; speed: number; hp: number; damage: number; range: number; cooldown: number // seconds
  splash: number; shell: number // projectile speed, px/s
  cost: number; build: number; tab: 'Infanterie' | 'Véhicules' | ''; text: string
}
const unit = (id: string, name: string, tab: UnitDef['tab'], radius: number, speed: number, hp: number, damage: number, range: number, cooldown: number, splash: number, shell: number, cost: number, build: number, text: string): UnitDef =>
  ({ id, name, tab, radius, speed, hp, damage, range, cooldown, splash, shell, cost, build, text })

export const UNITS: UnitDef[] = [
  unit('pelerin', 'Pèlerins', 'Infanterie', 17, 62, 60, 8, 250, 1.1, 0, 1500, 60, 2, 'La foule : tromblon, sabre et masque d’os.'),
  unit('harponneur', 'Harponneurs', 'Infanterie', 17, 58, 70, 26, 290, 2.4, 0, 900, 110, 3, 'Percent les blindages.'),
  unit('skiff', 'Skiff', 'Véhicules', 42, 150, 150, 9, 300, 0.5, 0, 1500, 220, 4, 'Éclaireur à voile, très rapide.'),
  unit('carene', 'Carène', 'Véhicules', 62, 74, 420, 48, 400, 2.6, 60, 1100, 450, 7, 'Char blindé d’une quille retournée.'),
  unit('ossuaire', 'Ossuaire', 'Véhicules', 88, 44, 1700, 90, 420, 2.2, 95, 1100, 1500, 16, 'Colosse. Les morts autour de lui le réparent.'),
  unit('racleuse', 'Racleuse', 'Véhicules', 66, 64, 500, 0, 0, 1, 0, 1, 500, 8, 'Récolte le sel et le rapporte à la Saline.'),
  unit('phare', 'Phare', '', 80, 0, 1400, 34, 520, 1.5, 40, 1300, 0, 0, 'Tour de défense.'),
]
export const T = Object.fromEntries(UNITS.map((u, i) => [u.id, i])) as Record<string, number>
