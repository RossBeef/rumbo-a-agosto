# Rumbo a agosto

App de gimnasio para el móvil: se instala desde Chrome, funciona sin conexión y guarda los datos solo en el teléfono.

## Publicarla en GitHub Pages (una vez)

1. En github.com, crea un repositorio **público** y vacío llamado `rumbo-a-agosto`, sin README. Con el plan gratuito, Pages necesita que sea público.
2. En **Settings → Pages → Source** elige **GitHub Actions**.
3. En esta carpeta, cambiando `TU_USUARIO`:

   ```powershell
   git init -b main
   git add .
   git status
   git commit -m "Primera version"
   git remote add origin https://github.com/TU_USUARIO/rumbo-a-agosto.git
   git push -u origin main
   ```

   En `git status` **no** deben aparecer `datos-personales` ni `prompt-app-gym.md`: están excluidos en `.gitignore`.
4. En un par de minutos estará en `https://TU_USUARIO.github.io/rumbo-a-agosto/`. El progreso se ve en la pestaña **Actions**.

Para publicar cambios: `git add .`, `git commit -m "Cambios"` y `git push`. Tus datos del móvil no se tocan.

## En el móvil

1. Pasa `datos-personales/historial-inicial.json` al móvil (cable, Drive…).
2. Abre la dirección en Chrome, menú **⋮ → Añadir a pantalla de inicio → Instalar**.
3. Abre la app instalada, pulsa **Importar mi historial** y elige el archivo.

Exporta una copia de vez en cuando en **Ajustes → Copia de seguridad**: si borras los datos de Chrome o pierdes el móvil, es lo único que queda.

## Desarrollo

- `npm run dev`: abrir en el ordenador.
- `npm run comprobar`: todos los tests de lógica y de la app en un navegador de móvil. La primera vez en otro ordenador, antes: `npx playwright install --only-shell chromium`.

`src/logic` contiene las reglas (progresión, planificación, fases, copias) sin nada de interfaz. `src/ui` son las pantallas. `src/store.ts` guarda en IndexedDB. Usa Vite, React y TypeScript, sin más librerías en la app.
