# Le Masque de sel

Prototype d'un jeu de stratégie en temps réel, gothique et jouable dans le navigateur : un océan a disparu, ses pirates fanatiques se font la guerre sur le sel.

**Jouer : https://hyruuk.github.io/masque-de-sel/**

- Cadre à la souris : choisir ses troupes. Clic droit : avancer et attaquer.
- `A` : toute l'armée. Molette : zoom. Flèches : se déplacer.
- Barre de droite : recruter avec le sel que rapportent les Racleuses.

## Développement

```sh
npm install
npx vite          # serveur local
npm test          # simulation
npm run build
```

`src/sim` is the deterministic battle, `src/render` the PixiJS view, `art3d` the Blender scripts. To rebuild the art: `art3d/bakeall.sh`, then `python3 tools/atlas.py`.
