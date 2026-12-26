# Plan: portfolio game, foundation only

Status: **accepted** (owner's choice on 2026-12-26: repository scaffold, core, DE/EN texts). Rooms, game types and content come in a separate pass by the owner.

## Goal

A technical foundation for a portfolio game (ZHdK application, Bachelor Game Design) on which the rooms are built later.

## Already decided

- **Domain:** `zhdk-portfolio.ditshej.ch`, submitted online.
- **Look:** flat vector, pastel "sky, petrol and coral", variant **3g**. Character: the ghost from ditshej.ch.
- **Element library:** document "Element library · Pastel 3g"; in the repository as `docs/element-library.md`.
- **Tech:** Three.js with TypeScript and Vite. One core; each room is its own module.
- **Language:** German and English.
- **Devices:** desktop and phone.
- **Hosting:** Plesk at Metanet, static site. Deploy only after the owner's go.

## Scope of the foundation

1. Repository scaffold: Vite, TypeScript, Three.js, lint and tests.
2. Core: controls (keyboard, click/touch), interface for room modules, room switching via menu.
3. Texts DE/EN: one translation file per language, language switch.

To test the core there are only two simple placeholder rooms (no design).

## Non-goals (for now)

- Example room (entrance hall with the ghost) and list view: later.
- Rooms, game types, content, glasses: come in the owner's pass.
- Deploy to the server.

## Tasks

- One task for Gimli: scaffold + core + DE/EN texts as one pull request.
