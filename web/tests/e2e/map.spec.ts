import { expect, test as base, type Page } from "@playwright/test";

// Sin servicios externos: el mapa base y el pronóstico se reemplazan por respuestas fijas.
// Cualquier error de JavaScript en la página hace fallar el test.
const test = base.extend<{ page: Page }>({
  page: async ({ page }, provide) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.route("https://basemaps.cartocdn.com/**", (route) =>
      route.fulfill({
        json: { version: 8, sources: {}, layers: [{ id: "background", type: "background", paint: { "background-color": "#000" } }] },
      }),
    );
    await page.route("https://api.open-meteo.com/**", (route) => route.abort());
    await provide(page);
    expect(errors).toEqual([]);
  },
});

/** Proporción de píxeles cálidos en la franja central del mapa, donde no hay paneles. */
async function warmPixels(page: Page) {
  const { width, height } = page.viewportSize()!;
  const clip = { x: width * 0.35, y: height * 0.24, width: width * 0.4, height: height * 0.18 };
  const png = (await page.screenshot({ clip })).toString("base64");
  return page.evaluate(async (data) => {
    const bitmap = await createImageBitmap(await (await fetch(`data:image/png;base64,${data}`)).blob());
    const ctx = new OffscreenCanvas(bitmap.width, bitmap.height).getContext("2d")!;
    ctx.drawImage(bitmap, 0, 0);
    const { data: px } = ctx.getImageData(0, 0, bitmap.width, bitmap.height);
    let warm = 0;
    for (let i = 0; i < px.length; i += 4) if (px[i] > 150) warm++;
    return warm / (px.length / 4);
  }, png);
}

const expectMapDrawn = (page: Page) => expect.poll(() => warmPixels(page), { timeout: 30_000 }).toBeGreaterThan(0.3);
const card = (page: Page) => page.getByRole("article");

test("un enlace compartido abre el barrio y el verano elegidos", async ({ page }) => {
  await page.goto("/?barrio=centro&verano=2020");
  await expect(card(page).getByRole("heading", { name: "Centro" })).toBeVisible();
  await expect(page.locator(".timeline")).toHaveValue("6");
  await expectMapDrawn(page);
});

test("el mapa se vuelve a dibujar al ir a un barrio y volver", async ({ page }) => {
  await page.goto("/?barrio=centro");
  await expectMapDrawn(page);
  await card(page).getByRole("link", { name: "Ver todos los datos" }).click();
  await expect(page).toHaveURL("/barrio/centro");
  await page.getByRole("link", { name: "Ver en el mapa" }).click();
  await expect(page).toHaveURL("/?barrio=centro");
  await expect(card(page).getByRole("heading", { name: "Centro" })).toBeVisible();
  await expectMapDrawn(page);
});

test("buscar un barrio lo selecciona y actualiza la URL", async ({ page }) => {
  await page.goto("/");
  await expectMapDrawn(page);
  await page.getByRole("combobox", { name: "Buscar un barrio" }).fill("villa luj");
  await page.getByRole("option", { name: /Villa Luján/ }).click();
  await expect(card(page).getByRole("heading", { name: "Villa Luján" })).toBeVisible();
  await expect(page).toHaveURL("/?barrio=villa-lujan");
  await expectMapDrawn(page);
  await page.getByRole("button", { name: "Cerrar ficha del barrio" }).click();
  await expect(page).toHaveURL("/");
});

test("la ficha y la página del barrio muestran los espacios verdes cercanos", async ({ page }) => {
  await page.goto("/?barrio=centro");
  await expect(card(page).getByRole("listitem").filter({ hasText: "Plaza Independencia" })).toContainText("200 m");
  await page.goto("/barrio/centro");
  await expect(page.getByRole("heading", { name: "Espacios verdes cercanos" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Plaza Independencia" })).toBeVisible();
});

test("se comparan dos barrios desde la ficha", async ({ page }) => {
  await page.goto("/?barrio=centro");
  await card(page).getByRole("link", { name: "Comparar con otro barrio" }).click();
  await expect(page).toHaveURL("/comparar?a=centro");
  await expect(page.getByRole("combobox", { name: "Primer barrio" })).toHaveValue("Centro");
  await page.getByRole("combobox", { name: "Segundo barrio" }).fill("yerba");
  await page.getByRole("option", { name: /^Yerba Buena/ }).click();
  await expect(page).toHaveURL("/comparar?a=centro&b=yerba-buena");
  await expect(page.getByRole("heading", { name: /^Centro es .* más caliente que Yerba Buena$/ })).toBeVisible();
});

test("el enlace de una comparación lleva los dos barrios en el título", async ({ page }) => {
  await page.goto("/comparar?a=vial-1&b=centro"); // vial-1 es un slug viejo
  await expect(page).toHaveTitle(/^Vial I o Centro/);
  await page.goto("/comparar?a=no-existe&b=centro");
  await expect(page.getByRole("heading", { name: "Comparar Centro con" })).toBeVisible();
});

test("mi ubicación encuentra el barrio", async ({ page, context }) => {
  await context.grantPermissions(["geolocation"]);
  await context.setGeolocation({ latitude: -26.8283, longitude: -65.20534 });
  await page.goto("/");
  await page.getByRole("button", { name: "Usar mi ubicación" }).click();
  await expect(card(page).getByRole("heading", { name: "Centro" })).toBeVisible();
});

test("el ranking filtra sin cambiar el puesto", async ({ page }) => {
  await page.goto("/barrios");
  const table = page.getByRole("table").first();
  await expect(table.getByRole("row").nth(1)).toContainText("Centro");
  await page.getByRole("searchbox").fill("yerba buena");
  await expect(page.getByRole("status")).toContainText(/^\d+ de \d+ barrios$/);
  await expect(table.getByRole("row").nth(1).getByRole("cell").first()).not.toHaveText("1");
});

test("un barrio muy chico aparece en el ranking sin puesto", async ({ page }) => {
  await page.goto("/barrios");
  await page.getByRole("searchbox").fill("seoc");
  const row = page.getByRole("table").first().getByRole("row").nth(1);
  await expect(row).toContainText("SEOC");
  await expect(row.getByRole("cell").first()).toHaveText("-");
});

test("un barrio unido con otro redirige a su página actual", async ({ page }) => {
  await page.goto("/barrio/vial-1");
  await expect(page).toHaveURL("/barrio/vial-i");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Vial I");
});

test("las páginas del sitemap tienen sus datos para buscadores en el head", async ({ request }) => {
  const sitemap = await (await request.get("/sitemap.xml")).text();
  const paths = [...sitemap.matchAll(/<loc>([^<]*)/g)].map(([, url]) => new URL(url).pathname);
  expect(paths.length).toBeGreaterThan(150);
  expect(sitemap.match(/<lastmod>/g)).toHaveLength(paths.length);
  const titles = new Set<string>();
  for (const path of [...paths, "/comparar?a=centro&b=yerba-buena"]) {
    const html = await (await request.get(path)).text();
    const head = html.slice(0, html.indexOf("</head>"));
    const title = head.match(/<title>([^<]*)/)?.[1] ?? "";
    const description = head.match(/<meta name="description" content="([^"]*)/)?.[1] ?? "";
    expect(title, path).toMatch(/\S/);
    expect(title.length, `${path}: ${title}`).toBeLessThanOrEqual(75);
    expect(description, path).toMatch(/\S/);
    expect(description.length, `${path}: ${description}`).toBeLessThanOrEqual(180);
    expect(head, path).toContain('rel="canonical"');
    titles.add(title);
  }
  expect(titles.size).toBe(paths.length + 1);
});

test("cada comparación tiene su imagen para redes", async ({ page, request }) => {
  await page.goto("/comparar?a=centro&b=yerba-buena");
  const image = new URL((await page.locator('meta[property="og:image"]').getAttribute("content"))!);
  expect(image.pathname).toBe("/comparar/imagen");
  const response = await request.get(image.pathname + image.search);
  expect(response.headers()["content-type"]).toBe("image/png");
  expect((await request.get("/comparar/imagen?a=centro&b=no-existe")).status()).toBe(404);
});

test("cada barrio tiene su imagen para redes", async ({ page, request }) => {
  await page.goto("/barrio/centro");
  const image = new URL((await page.locator('meta[property="og:image"]').getAttribute("content"))!);
  const response = await request.get(image.pathname + image.search);
  expect(response.headers()["content-type"]).toBe("image/png");
});

test("la línea de tiempo avisa cuando un verano tiene pocas mediciones", async ({ page }) => {
  await page.goto("/?verano=2015");
  await expect(page.getByText("Pocas mediciones: menos preciso")).toBeVisible();
  await page.locator(".timeline").fill("9"); // 2023
  await expect(page.getByText("Pocas mediciones: menos preciso")).toBeHidden();
  await expect(page.locator(".timeline")).toHaveAttribute("aria-valuetext", /^Verano 2022-23, \d+ mediciones$/);
});

test("sin WebGL se explica el problema y se puede buscar un barrio igual", async ({ page }) => {
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string, ...args: unknown[]) {
      return type.startsWith("webgl") ? null : original.call(this, type as "2d", ...(args as []));
    } as typeof original;
  });
  await page.goto("/?vista=plantar");
  await expect(page.getByRole("heading", { name: "Este navegador no puede mostrar el mapa 3D" })).toBeVisible();
  await expect(page.locator(".timeline")).toHaveCount(0);
  await page.getByRole("combobox", { name: "Buscar un barrio" }).fill("villa luj");
  await page.getByRole("option", { name: /Villa Luján/ }).click();
  await expect(card(page).getByRole("heading", { name: "Villa Luján" })).toBeVisible();
  await page.getByRole("button", { name: "Cerrar ficha del barrio" }).click();
  await page.getByRole("link", { name: "Ver el ranking de barrios" }).click();
  await expect(page).toHaveURL("/barrios");
});

test("los datos se descargan desde el ranking", async ({ page }) => {
  await page.goto("/barrios");
  const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("link", { name: "descargar los datos" }).click()]);
  expect(download.suggestedFilename()).toBe("termometro-urbano-tucuman-barrios.csv");
  await page.getByRole("link", { name: "Qué trae la descarga y su licencia" }).click();
  await expect(page.getByRole("heading", { name: "Datos abiertos" })).toBeInViewport();
});
