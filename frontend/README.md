# Frontend (React + Vite)

Aplicación en React con JSX, sin TypeScript. Habla con la API del backend en `/api`.

## Desarrollo

```bash
cd frontend
npm install
npm run dev        # http://localhost:5173 (requiere el backend en el puerto 3000)
```

En desarrollo, Vite reenvía las peticiones `/api` al backend (ver `vite.config.js`).

## Producción

```bash
npm run build      # genera frontend/dist, que el backend sirve en http://localhost:3000
```
