import { defineConfig, devices } from "@playwright/test";

const PORT = 3458;
// WebGL por software: los servidores de integración continua no tienen placa de video
const launchOptions = { args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] };

export default defineConfig({
  testDir: "tests/e2e",
  timeout: 120_000,
  expect: { timeout: 20_000 },
  workers: 2,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: `http://localhost:${PORT}`,
    contextOptions: { reducedMotion: "reduce" }, // sin la animación de entrada
    trace: "retain-on-failure",
    launchOptions,
  },
  // Pantallas chicas y sin densidad extra: dibujar el mapa por software es lento
  projects: [
    { name: "escritorio", use: { ...devices["Desktop Chrome"], viewport: { width: 1024, height: 640 } } },
    { name: "celular", use: { ...devices["Pixel 7"], deviceScaleFactor: 1 } },
  ],
  // Prueba el build de producción: correr antes `npm run build`
  webServer: { command: `npm run start -- -p ${PORT}`, url: `http://localhost:${PORT}`, reuseExistingServer: false },
});
