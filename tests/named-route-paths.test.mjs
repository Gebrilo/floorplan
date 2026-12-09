// Screens whose address is a name instead of text. Many apps keep every address in one file and name it in the
// route table (path: paths.orders.path), often spread over feature folders with a helper around the page import.
// The scan reads one file at a time, so it records the name, and the build reads the text the name stands for.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeProject, scanAndBuild, readGraph, cleanup } from './helpers.mjs';

const page = (name) => `export default function ${name}() {\n  return null;\n}\n`;
const screensOf = (files) => {
  const root = makeProject(files, { arch: { project: { name: 'Sample', summary: 'A sample app.' }, nodes: [{ id: 'web', label: 'Website', kind: 'ui', summary: 'The website.', paths: ['src/**'] }] } });
  try {
    scanAndBuild(root);
    return readGraph(root).screens.map((s) => `${s.url} ${s.file}`).sort();
  } finally { cleanup(root); }
};

test('addresses kept in one object and named in route tables spread over feature folders', () => {
  const screens = screensOf({
    'package.json': JSON.stringify({ name: 'shop', dependencies: { react: '^19.0.0', 'react-router': '^7.0.0' } }),
    'tsconfig.json': JSON.stringify({ compilerOptions: { baseUrl: '.', paths: { '@/*': ['src/*'] } } }),
    'src/lib/paths.ts': [
      `export const paths = {`,
      `  home: { path: "/" },`,
      `  orders: {`,
      `    path: "/orders",`,
      `    // a link builder beside the address: its text isn't an address`,
      `    href: (id: string) => \`/orders/\${id}\`,`,
      `    detail: { path: "/orders/:id" },`,
      `  },`,
      `  settings: { path: "/settings", team: { path: "team" } },`,
      `  "sign-in": { path: "/sign-in" },`,
      `} as const;`,
    ].join('\n'),
    'src/utils/lazyPage.ts': `export default function lazyPage(page: Promise<{ default: unknown }>, name: string) {\n  return async () => ({ Component: (await page).default, name });\n}\n`,
    'src/features/orders/index.ts': [
      `import type { RouteObject } from "react-router";`,
      `import { paths } from "@/lib/paths";`,
      `import lazyPage from "@/utils/lazyPage";`,
      `export const orderRoutes = [`,
      `  {`,
      `    path: paths.orders.path,`,
      `    children: [`,
      `      { index: true, lazy: lazyPage(import("@/features/orders/OrderList"), paths.orders.path) },`,
      `      {`,
      `        path: paths.orders.detail.path,`,
      `        lazy: lazyPage(`,
      `          import("@/features/orders/OrderDetail"),`,
      `          paths.orders.detail.path,`,
      `        ),`,
      `      },`,
      `    ],`,
      `  },`,
      `] satisfies RouteObject[];`,
    ].join('\n'),
    'src/features/orders/OrderList.tsx': page('OrderList'),
    'src/features/orders/OrderDetail.tsx': page('OrderDetail'),
    'src/features/settings/index.ts': [
      `import type { RouteObject } from "react-router";`,
      `import { paths as p } from "@/lib/paths";`,
      `export const settingsRoutes: RouteObject[] = [`,
      `  {`,
      `    path: p.settings.path,`,
      `    children: [`,
      `      { path: p.settings.team.path, lazy: () => import("./Team") },`,
      `      { path: "billing", lazy: () => import("./Billing") },`,
      `    ],`,
      `  },`,
      `];`,
    ].join('\n'),
    'src/features/settings/Team.tsx': page('Team'),
    'src/features/settings/Billing.tsx': page('Billing'),
    'src/features/home/index.ts': [
      `import type { RouteObject } from "react-router";`,
      `import { paths } from "@/lib/paths";`,
      `import lazyPage from "@/utils/lazyPage";`,
      `export const homeRoute = {`,
      `  path: paths.home.path,`,
      `  lazy: lazyPage(import("./Home"), ""),`,
      `} satisfies RouteObject;`,
      `export const signInRoute = { path: paths["sign-in"].path, lazy: () => import("./SignIn") } satisfies RouteObject;`,
    ].join('\n'),
    'src/features/home/Home.tsx': page('Home'),
    'src/features/home/SignIn.tsx': page('SignIn'),
    'src/App.tsx': [
      `import { createBrowserRouter, RouterProvider } from "react-router";`,
      `import { orderRoutes } from "@/features/orders";`,
      `import { settingsRoutes } from "@/features/settings";`,
      `import { homeRoute } from "@/features/home";`,
      `const router = createBrowserRouter([homeRoute, ...orderRoutes, ...settingsRoutes]);`,
      `export default function App() {\n  return <RouterProvider router={router} />;\n}`,
    ].join('\n'),
  });
  assert.deepEqual(screens, [
    '/ src/features/home/Home.tsx',
    '/orders src/features/orders/OrderList.tsx',          // the index page takes the named address above it
    '/orders/:id src/features/orders/OrderDetail.tsx',    // the page import sits on the line after its key
    '/settings/billing src/features/settings/Billing.tsx', // text under a name
    '/settings/team src/features/settings/Team.tsx',       // a name under a name, joined
    // paths["sign-in"].path isn't a plain name, so it's left alone, as before
  ]);
});

test('addresses kept as constants, an enum, a default export, or behind an index file', () => {
  const screens = screensOf({
    'package.json': JSON.stringify({ name: 'store', dependencies: { vue: '^3.5.0', 'vue-router': '^4.5.0' } }),
    'src/router/names.ts': [
      `const BASE = '/shop';`,
      `export const CART = \`\${BASE}/cart\`;`,
      `export enum Routes { Checkout = '/shop/checkout', Help = "/help" }`,
      `/* a note with an apostrophe: it's skipped */`,
      `const table = Object.freeze({ account: { root: '/account', orders: 'orders' }, old: CART });`,
      `export default table;`,
    ].join('\n'),
    'src/router/index.ts': `export * from './names';\n`,
    'src/router/routes.ts': [
      `import { createRouter, createWebHistory } from 'vue-router';`,
      `import * as names from './names';`,
      `import table from './names';`,
      `import { CART, Routes as R } from './index';`,
      `const ABOUT = '/about';`,
      `const LOCAL = ABOUT;`,
      `export default createRouter({`,
      `  history: createWebHistory(),`,
      `  routes: [`,
      `    { path: CART, component: () => import('../views/Cart.vue') },`,
      `    { path: R.Checkout, component: () => import('../views/Checkout.vue') },`,
      `    { path: names.Routes.Help, component: () => import('../views/Help.vue') },`,
      `    { path: table.account.root, children: [{ path: table.account.orders, component: () => import('../views/Orders.vue') }] },`,
      `    { path: LOCAL, component: () => import('../views/About.vue') },`,
      `  ],`,
      `});`,
    ].join('\n'),
    ...Object.fromEntries(['Cart', 'Checkout', 'Help', 'Orders', 'About'].map((n) => [`src/views/${n}.vue`, `<template><main>${n}</main></template>\n`])),
  });
  assert.deepEqual(screens, [
    '/about src/views/About.vue',            // a constant of the route file itself, standing for another
    '/account/orders src/views/Orders.vue',  // a default export, wrapped in a call
    '/help src/views/Help.vue',              // import * as names
    '/shop/cart src/views/Cart.vue',         // another constant inside the text, through an index file
    '/shop/checkout src/views/Checkout.vue', // a string enum, imported under another name
  ]);
});

test('a name that cannot be read changes nothing', () => {
  const routes = (rows) => [
    `import { createBrowserRouter } from "react-router";`,
    `import { settings } from "./settings";`,
    `const ANY = "*";`,
    `interface AppRoute { path: string, lazy: () => Promise<unknown> }`,
    `export const router = createBrowserRouter([`,
    ...rows,
    `]);`,
  ].join('\n');
  const rest = {
    'package.json': JSON.stringify({ name: 'app', dependencies: { react: '^19.0.0', 'react-router': '^7.0.0' } }),
    // worked out when the app runs: nothing to read
    'src/settings.ts': `export const settings = loadSettings();\nexport function loadSettings() {\n  return JSON.parse(localStorage.getItem("settings") || "{}");\n}\n`,
    ...Object.fromEntries(['List', 'Detail', 'Missing', 'Plain'].map((n) => [`src/${n}.tsx`, page(n)])),
  };
  const withNames = screensOf({
    ...rest,
    'src/routes.ts': routes([
      `  { path: settings.base, children: [{ path: "list", lazy: () => import("./List") }] },`, // the page keeps its own text
      `  { path: settings.detail, lazy: () => import("./Detail") },`,                             // no address: no screen
      `  { path: ANY, lazy: () => import("./Missing") },`,                                        // "any other address" is never a screen
      `  { path: "/plain", lazy: () => import("./Plain") },`,
    ]),
  });
  // the same table with the unreadable names taken out is what the map showed before names were read
  const without = screensOf({
    ...rest,
    'src/routes.ts': routes([
      `  { children: [{ path: "list", lazy: () => import("./List") }] },`,
      `  { path: "/plain", lazy: () => import("./Plain") },`,
    ]),
  });
  assert.deepEqual(withNames, ['/list src/List.tsx', '/plain src/Plain.tsx']);
  assert.deepEqual(withNames, without);
});
