import { expect, test as base, type Page } from "@playwright/test";
import type { Simulation } from "../../src/lib/game/simulation";

// Cualquier error de JavaScript en la página hace fallar el test.
const test = base.extend<{ page: Page }>({
  page: async ({ page }, provide) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    // La partida en curso queda a mano para acomodar la situación que se quiere probar
    await page.addInitScript(() => {
      window.__siesta = (sim, view) => Object.assign(window, { sim, view });
    });
    await provide(page);
    expect(errors).toEqual([]);
  },
});

type WithSim = Window & { sim?: Simulation; view?: { drawn: { vehicles: number; people: number } } };
const game = (page: Page) => page.getByTestId("juego");
const phase = (page: Page, name: string) => expect(game(page)).toHaveAttribute("data-phase", name, { timeout: 45_000 });
const level = (page: Page, n: number) => page.getByRole("list", { name: "Niveles" }).getByRole("button").nth(n - 1);
const time = (page: Page) => page.evaluate(() => (window as WithSim).sim!.time);

async function start(page: Page) {
  await page.goto("/juego");
  await level(page, 1).click();
  await page.getByRole("button", { name: "Salir a las 17:30" }).click();
  await phase(page, "playing");
  await expect.poll(() => page.evaluate(() => !!(window as WithSim).sim)).toBe(true);
}

test("el personaje se mueve y la partida se puede pausar", async ({ page }) => {
  await start(page);
  await expect(page.getByTestId("vida")).toBeVisible();
  await page.keyboard.down("w");
  await expect.poll(() => page.evaluate(() => (window as WithSim).sim!.distance), { timeout: 45_000 }).toBeGreaterThan(2);
  await page.keyboard.up("w");
  await page.keyboard.press("Escape");
  await phase(page, "paused");
  const before = await time(page);
  await page.waitForTimeout(500);
  expect(await time(page)).toBe(before);
  await page.getByRole("button", { name: "Seguir" }).click();
  await expect.poll(() => time(page)).toBeGreaterThan(before);
});

test("solo se dibujan los vehículos y peatones que entran en cámara", async ({ page }) => {
  await start(page);
  const count = () =>
    page.evaluate(() => {
      const { sim, view } = window as WithSim;
      return { ...view!.drawn, allVehicles: sim!.traffic.vehicles.length, allPeople: sim!.crowd.people.length };
    });
  await expect.poll(async () => (await count()).people).toBeGreaterThan(0);
  const c = await count();
  expect(c.vehicles).toBeLessThan(c.allVehicles / 2);
  expect(c.people).toBeLessThan(c.allPeople / 4);
});

test("la persona chocada contesta con un globo de diálogo", async ({ page }) => {
  await start(page);
  await page.evaluate(() => {
    const { sim } = window as WithSim;
    sim!.bumped.push(sim!.crowd.near.reduce((a, b) => (Math.hypot(a.x - sim!.x, a.y - sim!.y) < Math.hypot(b.x - sim!.x, b.y - sim!.y) ? a : b)));
  });
  const bubble = page.getByTestId("globo");
  await expect(bubble).toHaveText(/.{10,}/);
  await expect(bubble).toHaveCount(0, { timeout: 45_000 }); // después se va solo
});

test("una vecina saca charla y después deja seguir", async ({ page }) => {
  await start(page);
  await page.evaluate(() => {
    const { sim } = window as WithSim;
    const e = sim!.encounters.all.find((o) => o.kind === "dona")!;
    sim!.encounters.all.splice(0, Infinity, e);
    [sim!.x, sim!.y] = [e.x + Math.cos(e.angle), e.y + Math.sin(e.angle)];
  });
  await expect(page.getByText("Una vecina te sacó charla")).toBeVisible();
  await expect(page.getByTestId("globo").first()).toBeVisible();
  await expect.poll(() => page.evaluate(() => (window as WithSim).sim!.held), { timeout: 45_000 }).toBe(0);
});

test("en el celular se camina con la palanca", async ({ page }, info) => {
  test.skip(info.project.name !== "celular");
  await start(page);
  const box = (await page.getByTestId("palanca").boundingBox())!;
  const at = { pointerId: 7, pointerType: "touch", bubbles: true, clientX: box.x + box.width / 2 };
  await page.getByTestId("palanca").evaluate((el) => {
    el.setPointerCapture = () => {}; // el dedo simulado no existe para el navegador
  });
  await page.getByTestId("palanca").dispatchEvent("pointerdown", { ...at, clientY: box.y + 10 });
  await expect.poll(() => page.evaluate(() => (window as WithSim).sim!.distance), { timeout: 45_000 }).toBeGreaterThan(2);
  await expect(page.getByRole("button", { name: "Correr" })).toBeVisible();
});

test("sin vida da un golpe de calor y se puede reintentar", async ({ page }) => {
  await start(page);
  // Anota cada fase y si había un cartel: la animación dura poco para mirarla desde afuera
  await page.evaluate(() => {
    const seen: string[] = [];
    Object.assign(window, { seen });
    const root = document.querySelector("[data-phase]")!;
    new MutationObserver(() => seen.push(`${root.getAttribute("data-phase")} ${root.querySelector("[role=dialog]") ? "con" : "sin"} cartel`)).observe(root, { attributeFilter: ["data-phase"] });
    (window as WithSim).sim!.life = -5;
  });
  await expect.poll(() => page.evaluate(() => (window as unknown as { seen: string[] }).seen), { timeout: 45_000 }).toEqual(["burning sin cartel", "lost con cartel"]);
  await expect(page.getByRole("dialog", { name: "¡Oh, no! ¡Te dio un golpe de calor!" })).toBeVisible();
  await page.getByRole("button", { name: "Intentar de nuevo" }).click();
  await phase(page, "playing");
  await expect.poll(() => page.evaluate(() => (window as WithSim).sim!.life)).toBeGreaterThan(90);
});

test("llegar abre el nivel siguiente y queda guardado", async ({ page }) => {
  await start(page);
  await page.evaluate(() => {
    const sim = (window as WithSim).sim!;
    sim.life = 40;
    [sim.x, sim.y] = sim.world.goal;
  });
  await expect(page.getByRole("dialog", { name: "Llegaste a destino" })).toBeVisible();
  await expect(page.getByRole("dialog").getByRole("img", { name: "2 de 3 estrellas" })).toBeVisible();
  await page.getByRole("button", { name: "Siguiente nivel" }).click();
  await expect(page.getByRole("heading", { name: "Del Parque Avellaneda a El Bosque", level: 2 })).toBeVisible();
  await page.reload();
  await expect(level(page, 2)).toBeEnabled();
  await expect(level(page, 3)).toBeDisabled();
  await expect(level(page, 1).getByRole("img", { name: "2 de 3 estrellas" })).toBeVisible();
});

test("se puede salir a otra página en plena partida y volver a jugar", async ({ page }) => {
  await start(page);
  await page.evaluate(() => {
    const sim = (window as WithSim).sim!;
    [sim.x, sim.y] = sim.world.goal;
  });
  await page.getByRole("link", { name: /Cuánto calor hace de verdad/ }).click();
  await expect(page).toHaveURL("/barrio/yerba-buena");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.style.overflow)).not.toBe("hidden");
  await page.goBack();
  await expect(game(page)).toHaveCount(0);
  await level(page, 1).click();
  await page.getByRole("button", { name: "Salir a las 17:30" }).click();
  await phase(page, "playing");
  await expect(page.getByTestId("escena")).toBeVisible();
});

test("sin WebGL el juego explica el problema", async ({ page }) => {
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string, ...args: unknown[]) {
      return type.startsWith("webgl") ? null : original.call(this, type as "2d", ...(args as []));
    } as typeof original;
  });
  await page.goto("/juego");
  await level(page, 1).click();
  await page.getByRole("button", { name: "Salir a las 17:30" }).click();
  await expect(page.getByRole("dialog", { name: "Este navegador no puede mostrar el juego" })).toBeVisible();
  await page.getByRole("button", { name: "Elegir nivel" }).click();
  await expect(game(page)).toHaveCount(0);
});

test("three.js se descarga recién al empezar a jugar", async ({ page }) => {
  const scripts: Promise<string>[] = [];
  page.on("response", (r) => {
    if (new URL(r.url()).pathname.endsWith(".js")) scripts.push(r.text().catch(() => ""));
  });
  const hasThree = async () => (await Promise.all(scripts)).some((s) => s.includes("THREE.WebGLRenderer"));
  await page.goto("/juego", { waitUntil: "load" });
  await page.waitForTimeout(2000); // por si algo lo pidiera por adelantado
  expect(scripts.length).toBeGreaterThan(0);
  expect(await hasThree()).toBe(false);
  await level(page, 1).click();
  await expect.poll(hasThree).toBe(true);
});
