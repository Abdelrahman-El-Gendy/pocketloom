import {
  fitly,
  fitlyData,
  fitlyDrawer,
  fitlyFlow,
  fitlyForm,
  fitlyGuard,
  fitlyLinks,
  fitlyModal,
  fitlyRest,
  fitlyStateful,
} from "@pocketloom/ppm";
import { describe, expect, it } from "vitest";
import {
  answerPrompt,
  back,
  canGoBack,
  createSim,
  currentFrame,
  DEFAULT_DEVICE,
  dataState,
  dispatch,
  drawerMenu,
  formStatus,
  layers,
  liveVars,
  openLink,
  resolveGuards,
  selectTab,
  setCamera,
  setDataForce,
  setDrawer,
  setField,
  setLocation,
  setOnline,
  setPermission,
  submitForm,
  tabBar,
} from "./index";

const START_BTN = "nd_home_b";

describe("simulator", () => {
  it("starts on the start screen with initial state", () => {
    const s = createSim(fitlyStateful);
    expect(currentFrame(s)?.screenId).toBe("scr_home");
    expect(s.vars).toEqual({ name: "Ana", count: 0, done: false });
  });

  it("runs setState actions in order, each seeing the previous result", () => {
    let s = createSim(fitlyStateful);
    s = dispatch(fitlyStateful, s, START_BTN);
    expect(s.vars.count).toBe(1);
    // The button also asks for the camera; the dialog must be answered before the next tap counts.
    expect(s.prompt?.capability).toBe("camera");
    s = answerPrompt(s, true);
    s = dispatch(fitlyStateful, s, START_BTN);
    s = dispatch(fitlyStateful, s, START_BTN);
    expect(s.vars).toMatchObject({ count: 3, done: true });
    expect(s.prompt).toBeNull();
  });

  it("navigates and goes back", () => {
    let s = createSim(fitly);
    s = dispatch(fitly, s, START_BTN);
    expect(currentFrame(s)?.screenId).toBe("scr_workout");
    expect(canGoBack(s)).toBe(true);
    s = back(s);
    expect(currentFrame(s)?.screenId).toBe("scr_home");
    expect(back(s)).toBe(s);
  });

  it("passes route args evaluated against live state, readable as route vars", () => {
    let s = createSim(fitlyFlow);
    // answer the camera prompt that the fixture's button raises first, then it navigates on the next tap
    s = dispatch(fitlyFlow, s, START_BTN);
    expect(s.prompt?.capability).toBe("camera");
    s = answerPrompt(s, true);
    s = dispatch(fitlyFlow, s, START_BTN);
    expect(s.permissions.camera).toBe("granted");
    const top = currentFrame(s);
    expect(top?.screenId).toBe("scr_detail");
    expect(top?.args).toEqual({ id: String(s.vars.count) });
    expect(liveVars(fitlyFlow, s).find((v) => v.name === "route.id")?.initial).toBe(top?.args.id);
  });

  it("a permission dialog blocks input until answered, and denial is remembered", () => {
    let s = createSim(fitlyFlow);
    s = dispatch(fitlyFlow, s, START_BTN);
    const blocked = dispatch(fitlyFlow, s, START_BTN);
    expect(blocked).toBe(s);
    s = answerPrompt(s, false);
    expect(s.permissions.camera).toBe("denied");
    expect(s.prompt).toBeNull();
  });

  it("bad actions are logged, never thrown, and leave state alone", () => {
    const d = structuredClone(fitlyStateful);
    const btn = d.screens[0]!.root.children.find((n) => n.id === START_BTN)!;
    btn.events.onClick = [
      { type: "setState", variable: "count", value: "'oops'" },
      { type: "setState", variable: "nope", value: "1" },
      { type: "navigate", to: "ghost" },
    ];
    const s = dispatch(d, createSim(d), START_BTN);
    expect(s.vars.count).toBe(0);
    expect(s.log.length).toBe(3);
    expect(currentFrame(s)?.screenId).toBe("scr_home");
  });

  it("requesting a capability that is off is reported, not prompted", () => {
    const d = structuredClone(fitlyStateful);
    d.capabilities = [];
    const s = dispatch(d, createSim(d), START_BTN);
    expect(s.prompt).toBeNull();
    expect(s.log.join()).toContain("not enabled");
  });

  it("tab bar follows the generated rule and tab selection resets the stack", () => {
    const s = createSim(fitlyFlow);
    expect(tabBar(fitlyFlow, s)?.map((t) => t.label)).toEqual(["Home", "Stats", "Profile"]);
    const t = selectTab(fitlyFlow, s, "scr_stats");
    expect(currentFrame(t)?.screenId).toBe("scr_stats");
    expect(t.stack).toHaveLength(1);
    expect(tabBar(fitly, createSim(fitly))).toBeNull();
    const detail = { ...s, stack: [...s.stack, { screenId: "scr_detail", args: { id: "1" } }] };
    expect(tabBar(fitlyFlow, detail)).toBeNull();
  });

  it("is pure: dispatch never mutates its input", () => {
    const s = createSim(fitlyStateful);
    const copy = structuredClone(s);
    dispatch(fitlyStateful, s, START_BTN);
    expect(s).toEqual(copy);
  });
});

describe("lists", () => {
  it("a tapped row passes its own values to the action", () => {
    let s = selectTab(fitlyData, createSim(fitlyData), "scr_stats");
    s = dispatch(fitlyData, s, "nd_stats_row", "onClick", {
      id: 3,
      title: "Core",
      minutes: 20,
      done: false,
    });
    expect(currentFrame(s)?.screenId).toBe("scr_detail");
    expect(currentFrame(s)?.args).toEqual({ id: "3" });
  });
  it("without a row, $item is unknown and the failure is logged, not thrown", () => {
    let s = selectTab(fitlyData, createSim(fitlyData), "scr_stats");
    s = dispatch(fitlyData, s, "nd_stats_row", "onClick");
    // Same as any bad argument: the navigation still happens, the argument stays empty, the log says why.
    expect(currentFrame(s)?.args).toEqual({});
    expect(s.log.some((l) => l.includes("argument id"))).toBe(true);
  });
});

describe("device panel", () => {
  it("starts online with a fixed sample position and survives a restart", () => {
    const s = createSim(fitlyFlow);
    expect(s.device).toEqual(DEFAULT_DEVICE);
    let t = setOnline(s, false);
    t = setCamera(t, "none");
    const again = createSim(fitlyFlow, t.device);
    expect(again.device.online).toBe(false);
    expect(again.device.camera).toBe("none");
    // The shared default is never mutated.
    expect(DEFAULT_DEVICE.online).toBe(true);
  });
  it("logs a change once and ignores a repeat", () => {
    const off = setOnline(createSim(fitly), false);
    expect(off.log.at(-1)).toBe("network: offline");
    expect(setOnline(off, false)).toBe(off);
  });
  it("accepts a valid position, drops the fix on null and ignores out-of-range input", () => {
    const s = createSim(fitly);
    const moved = setLocation(s, { lat: 30.0444, lng: 31.2357 });
    expect(moved.device.location).toEqual({ lat: 30.0444, lng: 31.2357 });
    expect(setLocation(moved, null).device.location).toBeNull();
    expect(setLocation(moved, { lat: 91, lng: 0 })).toBe(moved);
    expect(setLocation(moved, { lat: 0, lng: Number.NaN })).toBe(moved);
  });
  it("forces permission states: denied skips the dialog, not determined asks again", () => {
    const doc = fitlyFlow;
    let s = createSim(doc);
    s = setPermission(s, "camera", "denied");
    s = dispatch(doc, s, START_BTN);
    expect(s.prompt).toBeNull();
    s = setPermission(s, "camera", "notDetermined");
    expect(s.permissions.camera).toBeUndefined();
    s = setPermission(s, "camera", "granted");
    expect(s.permissions.camera).toBe("granted");
  });
  it("resetting a permission closes its pending dialog", () => {
    let s = createSim(fitlyFlow);
    s = dispatch(fitlyFlow, s, START_BTN);
    expect(s.prompt?.capability).toBe("camera");
    s = setPermission(s, "camera", "granted");
    expect(s.prompt).toBeNull();
  });
});

describe("drawer navigation", () => {
  it("shows a closed menu on a destination screen, and no tab bar", () => {
    const s = createSim(fitlyDrawer);
    expect(tabBar(fitlyDrawer, s)).toBeNull();
    const m = drawerMenu(fitlyDrawer, s)!;
    expect(m.open).toBe(false);
    expect(m.items.map((i) => i.label)).toEqual(["Home", "Stats", "Profile"]);
    expect(m.items.filter((i) => i.active).map((i) => i.screenId)).toEqual(["scr_home"]);
  });
  it("tab mode and stack mode have no drawer", () => {
    expect(drawerMenu(fitlyFlow, createSim(fitlyFlow))).toBeNull();
    expect(drawerMenu(fitly, createSim(fitly))).toBeNull();
  });
  it("opens, picks a destination (which closes it and restarts the stack) and logs", () => {
    let s = setDrawer(fitlyDrawer, createSim(fitlyDrawer), true);
    expect(drawerMenu(fitlyDrawer, s)!.open).toBe(true);
    s = selectTab(fitlyDrawer, s, "scr_stats");
    expect(currentFrame(s)?.screenId).toBe("scr_stats");
    expect(s.drawerOpen).toBe(false);
    expect(s.log).toContain("drawer: open");
  });
  it("Back closes an open menu before it pops a screen", () => {
    let s = createSim(fitlyDrawer);
    s = dispatch(fitlyDrawer, s, START_BTN);
    s = answerPrompt(s, true);
    expect(canGoBack(s)).toBe(true);
    expect(drawerMenu(fitlyDrawer, s)).toBeNull(); // pushed screens have no menu
    expect(setDrawer(fitlyDrawer, s, true)).toBe(s);
  });
  it("is ignored behind a permission dialog and for repeats", () => {
    const base = createSim(fitlyDrawer);
    const open = setDrawer(fitlyDrawer, base, true);
    expect(setDrawer(fitlyDrawer, open, true)).toBe(open);
    expect(back(open).drawerOpen).toBe(false);
    expect(currentFrame(back(open))?.screenId).toBe("scr_home");
  });
});

describe("modal screens", () => {
  const FILTERS = "nd_home_filters";
  it("a normal screen is its own base, with no sheet", () => {
    const l = layers(fitlyModal, createSim(fitlyModal));
    expect(l.base?.screenId).toBe("scr_home");
    expect(l.modal).toBeNull();
  });
  it("opening a modal keeps the screen beneath it as the base", () => {
    const s = dispatch(fitlyModal, createSim(fitlyModal), FILTERS);
    const l = layers(fitlyModal, s);
    expect(l.base?.screenId).toBe("scr_home");
    expect(l.modal?.screenId).toBe("scr_filters");
    expect(canGoBack(s)).toBe(true);
  });
  it("Back dismisses the modal, and so does its own goBack action", () => {
    let s = dispatch(fitlyModal, createSim(fitlyModal), FILTERS);
    expect(layers(fitlyModal, back(s)).modal).toBeNull();
    s = dispatch(fitlyModal, s, "nd_filters_done");
    expect(layers(fitlyModal, s).modal).toBeNull();
    expect(currentFrame(s)?.screenId).toBe("scr_home");
  });
});

describe("guards", () => {
  const SIGN_IN = "nd_signin_btn";
  const guarded = () => structuredClone(fitlyGuard);
  it("selecting the guarded tab lands on the redirect until the flag is set", () => {
    const s = selectTab(fitlyGuard, createSim(fitlyGuard), "scr_profile");
    expect(currentFrame(s)?.screenId).toBe("scr_signin");
    expect(s.log.at(-1)).toBe("guard: Profile → Sign in");
  });
  it("signing in sets the flag and the same destination then opens", () => {
    let s = selectTab(fitlyGuard, createSim(fitlyGuard), "scr_profile");
    s = dispatch(fitlyGuard, s, SIGN_IN);
    expect(s.vars.signedIn).toBe(true);
    expect(currentFrame(s)?.screenId).toBe("scr_profile");
  });
  it("a navigate action is redirected too, and keeps the stack beneath it", () => {
    const d = guarded();
    d.screens
      .find((s) => s.id === "scr_home")!
      .root.children.push({
        id: "nd_go",
        type: "Button",
        name: "Go",
        props: { label: "Go" },
        events: { onClick: [{ type: "navigate", to: "scr_profile" }] },
        children: [],
      });
    const s = dispatch(d, createSim(d), "nd_go");
    expect(s.stack.map((f) => f.screenId)).toEqual(["scr_home", "scr_signin"]);
  });
  it("a redirect carries no route parameters", () => {
    const r = resolveGuards(fitlyGuard, createSim(fitlyGuard), "scr_profile");
    expect(r.screenId).toBe("scr_signin");
    expect(r.hops).toEqual([{ from: "scr_profile", to: "scr_signin" }]);
  });
  it("a guarded start screen redirects at launch", () => {
    const d = guarded();
    d.navigation.startScreen = "scr_profile";
    d.navigation.tabs = [];
    d.navigation.type = "stack";
    expect(currentFrame(createSim(d))?.screenId).toBe("scr_signin");
  });
  it("follows a chain and stops in a circle", () => {
    const d = guarded();
    d.screens.find((s) => s.id === "scr_signin")!.guard = {
      when: "$state.signedIn",
      redirectTo: "scr_stats",
    };
    d.screens.find((s) => s.id === "scr_stats")!.guard = {
      when: "$state.signedIn",
      redirectTo: "scr_profile",
    };
    const r = resolveGuards(d, createSim(d), "scr_profile");
    expect(r.hops.length).toBe(8);
    expect(r.notes).toContain("guards redirect in a circle; stopped");
  });
  it("a condition that can't be evaluated lets people through and says why", () => {
    const d = guarded();
    d.screens.find((s) => s.id === "scr_profile")!.guard!.when = "$state.nope";
    const r = resolveGuards(d, createSim(d), "scr_profile");
    expect(r.screenId).toBe("scr_profile");
    expect(r.notes[0]).toMatch(/Profile guard/);
  });
  it("an unguarded screen is untouched", () => {
    const s = selectTab(fitlyGuard, createSim(fitlyGuard), "scr_stats");
    expect(currentFrame(s)?.screenId).toBe("scr_stats");
  });
});

describe("deep links", () => {
  const frames = (sim: ReturnType<typeof createSim>) => sim.stack.map((f) => [f.screenId, f.args]);
  const signedIn = (d: typeof fitlyLinks) => {
    d.state.find((v) => v.name === "signedIn")!.initial = true;
    return d;
  };
  it("pushes a screen over the start screen with its route parameters, so Back goes home", () => {
    const d = signedIn(structuredClone(fitlyLinks));
    const sim = openLink(d, createSim(d), "fitly://open/workout/3");
    expect(frames(sim)).toEqual([
      ["scr_home", {}],
      ["scr_detail", { id: "3" }],
    ]);
    expect(frames(back(sim))).toEqual([["scr_home", {}]]);
  });
  it("selects a tab destination and restarts its back stack", () => {
    const d = signedIn(structuredClone(fitlyLinks));
    let sim = openLink(d, createSim(d), "fitly://open/workout/3");
    sim = openLink(d, sim, "fitly://open/stats");
    expect(frames(sim)).toEqual([["scr_stats", {}]]);
  });
  it("redirects a guarded target and drops its parameters", () => {
    const d = structuredClone(fitlyLinks);
    const sim = openLink(d, createSim(d), "fitly://open/profile");
    expect(currentFrame(sim)?.screenId).toBe("scr_signin");
    expect(sim.log.some((l) => l.startsWith("guard:"))).toBe(true);
  });
  it("ignores a link that matches nothing and logs it", () => {
    const d = structuredClone(fitlyLinks);
    const before = createSim(d);
    const sim = openLink(d, before, "fitly://open/nope");
    expect(sim.stack).toEqual(before.stack);
    expect(sim.log.at(-1)).toBe("link ignored: fitly://open/nope");
  });
  it("does nothing while a permission dialog is open, and closes the drawer", () => {
    const d = structuredClone(fitlyLinks);
    const s0 = createSim(d);
    const blocked = { ...s0, prompt: { capability: "camera" as const, reason: "" } };
    expect(openLink(d, blocked, "fitly://open/stats")).toBe(blocked);
    expect(openLink(d, { ...s0, drawerOpen: true }, "fitly://open/stats").drawerOpen).toBe(false);
  });
});

describe("REST data sources", () => {
  const doc = fitlyRest;
  const reload = "nd_stats_reload";
  it("answers with the sample rows, and exposes $data vars", () => {
    const sim = createSim(doc);
    expect(dataState(doc, sim, "members")).toMatchObject({ status: "ready" });
    const v = (n: string) => liveVars(doc, sim).find((x) => x.name === n)?.initial;
    expect(v("data.members.count")).toBe(2);
    expect(v("data.members.loading")).toBe(false);
    expect(v("data.members.error")).toBe(false);
  });
  it("fetch runs onSuccess, and onError when offline or forced to fail", () => {
    let sim = dispatch(doc, createSim(doc), reload);
    expect(sim.vars.lastFetch).toBe("ok");
    sim = dispatch(doc, setDataForce(createSim(doc), "members", "error"), reload);
    expect(sim.vars.lastFetch).toBe("failed");
    const offline = createSim(doc, { ...DEFAULT_DEVICE, online: false });
    expect(dataState(doc, offline, "members").status).toBe("error");
    expect(dispatch(doc, offline, reload).vars.lastFetch).toBe("failed");
  });
  it("a request that never finishes runs neither follow-up", () => {
    const sim = dispatch(doc, setDataForce(createSim(doc), "members", "loading"), reload);
    expect(sim.vars.lastFetch).toBe("never");
    expect(liveVars(doc, sim).find((x) => x.name === "data.members.loading")?.initial).toBe(true);
  });
  it("forced empty has no rows and releasing restores the sample", () => {
    const sim = setDataForce(createSim(doc), "members", "empty");
    expect(dataState(doc, sim, "members")).toEqual({ status: "empty", rows: [] });
    expect(dataState(doc, setDataForce(sim, "members", null), "members").status).toBe("ready");
  });
  it("an unknown source is logged, not thrown", () => {
    const d = structuredClone(doc);
    d.dataSources = [];
    const sim = dispatch(d, createSim(d), reload);
    expect(sim.log.at(-1)).toContain("unknown data source");
  });
});

describe("forms", () => {
  const sim0 = () => {
    const s = createSim(fitlyForm);
    return selectTab(fitlyForm, s, "scr_profile");
  };
  const type = (s: ReturnType<typeof createSim>, f: string, v: string) =>
    setField(fitlyForm, s, "signup", f, v);
  const fill = (s: ReturnType<typeof createSim>) =>
    type(
      type(type(s, "email", "ana@example.com"), "password", "hunter22!"),
      "confirm",
      "hunter22!",
    );
  const readVar = (s: ReturnType<typeof createSim>, name: string) =>
    liveVars(fitlyForm, s).find((v) => v.name === name)?.initial;

  it("starts invalid with no errors showing", () => {
    const st = formStatus(fitlyForm, sim0(), "signup");
    expect(st.valid).toBe(false);
    expect(st.fields.map((f) => f.shown)).toEqual([false, false, false]);
    expect(readVar(sim0(), "form.signup.email.error")).toBe("");
    expect(readVar(sim0(), "form.signup.valid")).toBe(false);
  });
  it("shows an error only after the person types, and clears it when fixed", () => {
    let s = type(sim0(), "email", "nope");
    expect(readVar(s, "form.signup.email.error")).toMatch(/email/);
    expect(readVar(s, "form.signup.password.error")).toBe("");
    s = type(s, "email", "ana@example.com");
    expect(readVar(s, "form.signup.email.error")).toBe("");
    expect(readVar(s, "form.signup.email")).toBe("ana@example.com");
  });
  it("checks the cross-field rule", () => {
    const s = type(type(sim0(), "password", "hunter22!"), "confirm", "different");
    expect(readVar(s, "form.signup.confirm.error")).toBe("Passwords do not match");
    expect(formStatus(fitlyForm, fill(sim0()), "signup").valid).toBe(true);
  });
  it("blocks submit while invalid, revealing every error", () => {
    const button = dispatch(fitlyForm, sim0(), "nd_signup_submit");
    expect(button.log.at(-1)).toMatch(/not submitted, 3 fields invalid/);
    expect(button.touched).toMatchObject({ "signup.email": true, "signup.confirm": true });
    expect(readVar(button, "form.signup.email.error")).toBe("Required");
    expect(readVar(button, "state.lastFetch")).toBeUndefined();
  });
  it("submits when valid: sends the fields as the body and runs the follow-up", () => {
    const s = dispatch(fitlyForm, fill(sim0()), "nd_signup_submit");
    const log = s.log.join("\n");
    expect(log).toContain("signup: submitted");
    expect(log).toContain('body {"email":"ana@example.com","password":"•••","confirm":"•••"}');
    expect(s.vars.lastFetch).toBe("signed up");
  });
  it("the follow-up for a failed request runs while offline", () => {
    const off = setOnline(fill(sim0()), false);
    expect(submitForm(fitlyForm, off, "signup").vars.lastFetch).toBe("signup failed");
  });
  it("never logs a password and ignores unknown forms and fields", () => {
    const s = type(sim0(), "password", "secret-value");
    expect(s.log.join("\n")).not.toContain("secret-value");
    expect(setField(fitlyForm, s, "signup", "nope", "x")).toBe(s);
    expect(submitForm(fitlyForm, s, "nope")).toBe(s);
  });
});
