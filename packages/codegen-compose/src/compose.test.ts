import { generate } from "@pocketloom/codegen-core";
import { RESERVED_NAMES } from "@pocketloom/expression";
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
  type PropValue,
  RESERVED,
  THEME_PRESETS,
  validateValue,
} from "@pocketloom/ppm";
import { describe, expect, it } from "vitest";
import { composeTarget } from "./index";

const files = () => generate(composeTarget, fitly);
describe("codegen-compose", () => {
  it("is deterministic", () => expect([...files()]).toEqual([...files()]));
  it("emits screen + viewmodel per screen", () => {
    const k = [...files().keys()];
    for (const n of ["Home", "Workout", "Stats", "Profile", "Settings"]) {
      expect(k.some((f) => f.endsWith(`screens/${n}Screen.kt`))).toBe(true);
      expect(k.some((f) => f.endsWith(`viewmodel/${n}ViewModel.kt`))).toBe(true);
    }
  });
  it("has no Pocketloom runtime dependency and no secrets", () => {
    for (const [k, c] of files()) {
      if (k === "README.md") continue;
      expect(c.toLowerCase()).not.toContain("pocketloom");
      expect(c).not.toMatch(/api[_-]?key|secret|password/i);
    }
  });
  it("escapes strings", () => {
    const d = structuredClone(fitly);
    d.screens[0]!.root.children[1]!.props.text = 'x"$y';
    const home = [...generate(composeTarget, d)].find(([k]) => k.endsWith("HomeScreen.kt"))![1];
    expect(home).toContain('"x\\"\\$y"');
  });
  it("adds permission entries to the manifest", () => {
    expect(files().get("androidApp/src/main/AndroidManifest.xml")).toContain("POST_NOTIFICATIONS");
  });
  it("matches golden Home screen", () => {
    expect([...files()].find(([k]) => k.endsWith("HomeScreen.kt"))![1]).toMatchSnapshot();
  });

  const themeKt = (doc = fitly) =>
    [...generate(composeTarget, doc)].find(([k]) => k.endsWith("Theme.kt"))![1];
  it("Theme.kt matches the golden snapshot", () => expect(themeKt()).toMatchSnapshot());
  it("emits a dark scheme, shapes, and follows the system setting", () => {
    const t = themeKt();
    expect(t).toContain("darkColorScheme(");
    expect(t).toContain("isSystemInDarkTheme()");
    expect(t).toContain("RoundedCornerShape(12.dp)");
  });
  it("applies a preset's light and dark colours and radius", () => {
    const doc = structuredClone(fitly);
    doc.theme.tokens = { ...THEME_PRESETS.harbor!.tokens };
    const t = themeKt(doc);
    expect(t).toContain("primary = Color(0xFF1D4ED8)");
    expect(t).toContain("primary = Color(0xFF93C5FD)");
    expect(t).toContain("RoundedCornerShape(8.dp)");
  });
  it("ignores malformed colours instead of emitting broken Kotlin", () => {
    const doc = structuredClone(fitly);
    doc.theme.tokens = { primary: "red); evil(", radius: "NaN" };
    const t = themeKt(doc);
    expect(t).not.toContain("evil");
    expect(t).toContain("primary = Color(0xFF4F46E5)");
  });

  describe("state and bindings", () => {
    const f = (name: string) =>
      [...generate(composeTarget, fitlyStateful)].find(([k]) => k.endsWith(name))![1];
    it("AppState.kt declares typed variables with initial values", () => {
      expect(f("AppState.kt")).toMatchSnapshot();
    });
    it("binds text to state and compiles setState actions", () => {
      const home = f("screens/HomeScreen.kt");
      expect(home).toContain(
        'Text(text = ("Hi " + AppState.name + "! Workouts: " + fmt(AppState.count))',
      );
      expect(home).toContain("AppState.count = (AppState.count + 1.0)");
      expect(home).toContain("AppState.done = ((AppState.count + 1.0) >= 3.0)");
      expect(home).toContain("import com.example.fitly.AppState");
      expect(home).toMatchSnapshot();
    });
    it("shared code uses only multiplatform APIs (no java.* or Math.*)", () => {
      for (const [k, c] of generate(composeTarget, fitlyStateful))
        if (k.startsWith("shared/src/commonMain")) {
          expect(c, k).not.toMatch(/\bMath\./);
          expect(c, k).not.toMatch(/import java\./);
        }
    });
    it("a project without state still emits an empty AppState object", () => {
      expect(f.length).toBeGreaterThan(0);
      const empty = [...generate(composeTarget, fitly)].find(([k]) =>
        k.endsWith("AppState.kt"),
      )![1];
      expect(empty).toContain("object AppState {\n}");
    });
    it("invalid bindings and actions degrade to safe Kotlin, never broken code or injection", () => {
      const doc = structuredClone(fitlyStateful);
      const home = doc.screens[0]!.root.children;
      home.find((n) => n.id === "nd_home_t")!.props.text = "=$state.nope + `";
      home.find((n) => n.id === "nd_home_b")!.events.onClick = [
        { type: "setState", variable: "count", value: "'oops'" },
        { type: "setState", variable: "ghost", value: "1" },
        { type: "setState", variable: "count", value: '"; System.exit(0); //' },
      ];
      const src = [...generate(composeTarget, doc)].find(([k]) => k.endsWith("HomeScreen.kt"))![1];
      expect(src).toContain('Text(text = ""');
      expect(src).toContain("// setState count: invalid value");
      expect(src).toContain("// setState: unknown variable");
      expect(src).not.toContain("System.exit");
    });
    it("expression semantics: precedence, string concat, functions", () => {
      const doc = structuredClone(fitlyStateful);
      const t = doc.screens[0]!.root.children.find((n) => n.id === "nd_home_t")!;
      t.props.text = "=upper($state.name) + ' ' + (1 + 2 * 3) + max(2, length($state.name))";
      const src = [...generate(composeTarget, doc)].find(([k]) => k.endsWith("HomeScreen.kt"))![1];
      expect(src).toContain("(AppState.name).uppercase()");
      expect(src).toContain("(1.0 + (2.0 * 3.0))");
      expect(src).toContain("maxOf(2.0, (AppState.name).length.toDouble())");
    });
  });

  describe("Android platform behaviour", () => {
    const withCaps = () => {
      const doc = structuredClone(fitly);
      doc.capabilities = [
        { id: "camera", enabled: true, reason: 'Scan "labels"' },
        { id: "location", enabled: true },
        { id: "push", enabled: true },
        { id: "biometrics", enabled: false },
      ];
      doc.screens[0]!.root.children.find((n) => n.id === "nd_home_b")!.events.onClick = [
        { type: "requestPermission", capability: "camera" },
      ];
      return doc;
    };
    const get = (doc: typeof fitly, suffix: string) =>
      [...generate(composeTarget, doc)].find(([k]) => k.endsWith(suffix))![1];

    it("edge-to-edge: the activity opts in and screens consume system insets once", () => {
      expect(get(fitly, "MainActivity.kt")).toContain("enableEdgeToEdge()");
      // Fitly screens start with a TopAppBar, which pads the top itself.
      const home = get(fitly, "screens/HomeScreen.kt");
      expect(home).toContain(
        "WindowInsets.safeDrawing.only(WindowInsetsSides.Horizontal + WindowInsetsSides.Bottom)",
      );
      const doc = structuredClone(fitly);
      doc.screens[0]!.root.children.shift(); // no app bar any more
      expect(get(doc, "screens/HomeScreen.kt")).toContain(
        ".windowInsetsPadding(WindowInsets.safeDrawing)",
      );
    });
    it("declares coarse and fine location together, push as POST_NOTIFICATIONS, no duplicates", () => {
      const m = get(withCaps(), "AndroidManifest.xml");
      expect(m).toContain("android.permission.CAMERA");
      expect(m).toContain("android.permission.ACCESS_COARSE_LOCATION");
      expect(m).toContain("android.permission.ACCESS_FINE_LOCATION");
      expect(m.match(/POST_NOTIFICATIONS/g)).toHaveLength(1);
      expect(m).not.toContain("USE_BIOMETRIC");
    });
    it("adjustResize only when a screen has a text field", () => {
      expect(get(fitly, "AndroidManifest.xml")).not.toContain("windowSoftInputMode");
      const doc = structuredClone(fitly);
      doc.screens[1]!.root.children.push({
        id: "tf",
        type: "TextField",
        name: "Field",
        props: {},
        events: {},
        children: [],
      });
      expect(get(doc, "AndroidManifest.xml")).toContain(
        'android:windowSoftInputMode="adjustResize"',
      );
    });
    it("permission action calls the platform hook; the activity implements the 3-state flow", () => {
      const doc = withCaps();
      expect(get(doc, "screens/HomeScreen.kt")).toContain('Permissions.request("camera")');
      const a = get(doc, "MainActivity.kt");
      expect(a).toContain("ContextCompat.checkSelfPermission"); // checked at call time, never cached
      expect(a).toContain("shouldShowRequestPermissionRationale"); // rationale path
      expect(a).toContain("ACTION_APPLICATION_DETAILS_SETTINGS"); // permanent denial
      expect(a).toContain(
        "Manifest.permission.ACCESS_COARSE_LOCATION, Manifest.permission.ACCESS_FINE_LOCATION",
      );
      expect(a).not.toMatch(/ACCESS_BACKGROUND_LOCATION/);
    });
    it("the developer's rationale text is escaped into the activity", () => {
      expect(get(withCaps(), "MainActivity.kt")).toContain('"camera" to "Scan \\"labels\\""');
    });
  });
});

describe("flow: tabs and route params", () => {
  const f = (name: string) =>
    [...generate(composeTarget, fitlyFlow)].find(([k]) => k.endsWith(name))![1];
  it("Navigation.kt matches the golden snapshot", () =>
    expect(f("Navigation.kt")).toMatchSnapshot());
  it("passes args and reads $route in the target screen", () => {
    expect(f("HomeScreen.kt")).toContain('navigator.navigate("/workout/:id", mapOf("id" to ');
    expect(f("WorkoutDetailScreen.kt")).toContain('navigator.arg("id")');
  });
  it("only builds a tab bar when tabs are selected and there are at least two", () => {
    expect(f("Navigation.kt")).toContain("NavigationBarItem");
    const stack = structuredClone(fitlyFlow);
    stack.navigation.type = "stack";
    const one = structuredClone(fitlyFlow);
    one.navigation.tabs = one.navigation.tabs.slice(0, 1);
    for (const d of [stack, one])
      expect(
        [...generate(composeTarget, d)].find(([k]) => k.endsWith("Navigation.kt"))![1],
      ).not.toContain("NavigationBar");
  });
  it("a missing or invalid arg degrades to an empty string, never broken Kotlin", () => {
    const d = structuredClone(fitlyFlow);
    const a = d.screens[0]!.root.children.find((n) => n.id === "nd_home_b")!.events.onClick!.find(
      (x) => x.type === "navigate",
    )!;
    if (a.type === "navigate") a.args = { id: "$state.nope +" };
    const home = [...generate(composeTarget, d)].find(([k]) => k.endsWith("HomeScreen.kt"))![1];
    expect(home).toContain('mapOf("id" to "")');
  });
});

describe("iOS host", () => {
  const files = () => generate(composeTarget, fitlyStateful);
  const f = (name: string) => [...files()].find(([k]) => k.endsWith(name))![1];
  it("emits an xcodegen project with usage strings from the capability reasons", () => {
    const yml = f("iosApp/project.yml");
    expect(yml).toContain('NSCameraUsageDescription: "Scan your meal to log calories"');
    expect(yml).toContain('NSLocationWhenInUseUsageDescription: "Find routes near you"');
    expect(yml).toContain("PRODUCT_BUNDLE_IDENTIFIER: com.example.fitly");
    expect(yml).toContain("UIBackgroundModes: [remote-notification]");
  });
  it("only asks for what is enabled, and has no usage keys for the rest", () => {
    const d = structuredClone(fitlyStateful);
    d.capabilities = [{ id: "location", enabled: true, reason: 'Say "hi"\nthere' }];
    const m = new Map(generate(composeTarget, d));
    const perms = [...m].find(([k]) => k.endsWith("IosPermissions.kt"))![1];
    expect(perms).toContain('"location" ->');
    expect(perms).not.toContain("AVCaptureDevice");
    const yml = [...m].find(([k]) => k.endsWith("project.yml"))![1];
    expect(yml).not.toContain("NSCameraUsageDescription");
    expect(yml).toContain('NSLocationWhenInUseUsageDescription: "Say \\"hi\\"\\nthere"');
  });
  it("the shared iOS entry point installs the permission handler", () => {
    expect(f("MainViewController.kt")).toContain("installIosPermissions()");
    expect(f("IosPermissions.kt")).toMatchSnapshot();
  });
});

describe("mock data", () => {
  const all = () => generate(composeTarget, fitlyData);
  const f = (name: string) => [...all()].find(([k]) => k.endsWith(name))![1];
  it("emits typed rows and sample data", () => expect(f("MockData.kt")).toMatchSnapshot());
  it("repeats the list template per row with the item's fields", () => {
    const stats = f("StatsScreen.kt");
    expect(stats).toContain("items(MockData.workouts) { item ->");
    expect(stats).toContain("item.title");
    expect(stats).toContain('"id" to (fmt(item.id))');
    expect(stats).toContain("import com.example.fitly.MockData");
    expect(stats).toMatchSnapshot();
  });
  it("types number fields as Double and keeps row values", () => {
    const m = f("MockData.kt");
    expect(m).toContain("val minutes: Double,");
    expect(m).toContain('WorkoutsRow(id = 1.0, title = "Upper body", minutes = 45.0, done = true)');
  });
  it("is deterministic and has no secrets or Pocketloom dependency", () => {
    expect([...all()]).toEqual([...all()]);
    expect(f("MockData.kt").toLowerCase()).not.toContain("pocketloom");
  });
  it("documents without collections get no MockData file or import", () => {
    const k = [...generate(composeTarget, fitly)];
    expect(k.some(([n]) => n.endsWith("MockData.kt"))).toBe(false);
    expect(k.find(([n]) => n.endsWith("HomeScreen.kt"))![1]).not.toContain("MockData");
  });
  it("a list with an unknown source still renders its children", () => {
    const d = structuredClone(fitlyData);
    d.screens.find((s) => s.id === "scr_stats")!.root.children.at(-1)!.props.source = "nope";
    const stats = [...generate(composeTarget, d)].find(([k]) => k.endsWith("StatsScreen.kt"))![1];
    expect(stats).not.toContain("items(MockData");
    expect(stats).toContain("item {");
  });
  it("shares the reserved-word list with the expression package", () => {
    expect([...RESERVED].sort()).toEqual([...RESERVED_NAMES].sort());
  });
});

describe("typography, spacing and elevation", () => {
  const themed = () => {
    const d = structuredClone(fitly);
    Object.assign(d.theme.tokens, {
      fontFamily: "serif",
      textScale: "1.25",
      spacing: "2",
      elevation: "6",
    });
    d.screens[0]!.root.children.push({
      id: "nd_card",
      type: "Card",
      name: "C",
      props: { padding: 12 },
      events: {},
      children: [],
    });
    return d;
  };
  const get = (d: typeof fitly, name: string) =>
    [...generate(composeTarget, d)].find(([k]) => k.endsWith(name))![1];
  it("scales gaps, padding and text sizes into the generated code", () => {
    const home = get(themed(), "HomeScreen.kt");
    expect(home).toContain("fontSize = 20.sp"); // 16 * 1.25
    expect(home).toContain("Arrangement.spacedBy(16.dp)"); // 8 * 2
    expect(home).toContain(".padding(24.dp)"); // 12 * 2
  });
  it("gives cards the elevation and emits a typography with the chosen family", () => {
    const d = themed();
    expect(get(d, "HomeScreen.kt")).toContain(
      "CardDefaults.cardElevation(defaultElevation = 6.dp)",
    );
    const theme = get(d, "Theme.kt");
    expect(theme).toContain("fontFamily = FontFamily.Serif");
    expect(theme).toContain("typography = AppTypography");
    expect(theme).toMatchSnapshot();
  });
  it("an unthemed project emits no typography or elevation", () => {
    expect(get(fitly, "Theme.kt")).not.toContain("Typography");
    expect(get(fitly, "HomeScreen.kt")).not.toContain("cardElevation");
  });
});

describe("iOS glass tab bar", () => {
  const all = (d = fitlyFlow) => generate(composeTarget, d);
  const f = (name: string, d = fitlyFlow) => [...all(d)].find(([k]) => k.endsWith(name))?.[1];
  it("tabbed projects get the hook, the iOS glue and the Swift bar", () => {
    const nav = f("Navigation.kt")!;
    expect(nav).toContain("var nativeTabBar: (@Composable (");
    expect(nav).toContain('Tab("/stats", "Stats", "chart")');
    // Material stays as the fallback (Android, or iOS without the host).
    // The bar sits above the home indicator, otherwise SwiftUI clips the capsule.
    expect(nav).toContain("Modifier.align(Alignment.BottomCenter).navigationBarsPadding()");
    expect(nav).toContain("NavigationBar {");
    expect(f("iosMain/kotlin/com/example/fitly/GlassTabBar.kt")).toContain(
      "fun installGlassTabBar(host: GlassTabBarHost?)",
    );
    expect(f("iosMain/kotlin/MainViewController.kt")).toContain(
      "MainViewController(glassTabBars: GlassTabBarHost? = null)",
    );
    expect(f("ContentView.swift")).toContain(
      "MainViewController(glassTabBars: GlassTabBarHostImpl())",
    );
    const swift = f("GlassTabBar.swift")!;
    expect(swift).toContain("glassEffect(.regular.interactive(), in: Capsule())");
    expect(swift).toContain("#available(iOS 26.0, *)");
    expect(swift).toMatchSnapshot();
  });
  it("projects without tabs are unchanged", () => {
    const keys = [...all(fitly).keys()];
    expect(keys.some((k) => k.endsWith("GlassTabBar.swift") || k.endsWith("GlassTabBar.kt"))).toBe(
      false,
    );
    expect(f("ContentView.swift", fitly)).toContain("MainViewController()");
    expect(f("ContentView.swift", fitly)).not.toContain("glassTabBars");
    expect(f("Navigation.kt", fitly)).not.toContain("nativeTabBar");
  });
  it("generated sources stay free of editor branding", () => {
    for (const [k, c] of all())
      if (k !== "README.md") expect(c.toLowerCase()).not.toContain("pocketloom");
  });
});

describe("drawer navigation", () => {
  const nav = () =>
    [...generate(composeTarget, fitlyDrawer)].find(([k]) => k.endsWith("Navigation.kt"))![1];
  const keys = () => [...generate(composeTarget, fitlyDrawer).keys()];
  it("wraps destination screens in a modal drawer with one item per destination", () => {
    const n = nav();
    expect(n).toContain("ModalNavigationDrawer(");
    expect(n).toContain("DrawerScaffold(navigator) { ScreenHost(navigator) }");
    expect(n).toContain('Tab("/stats", "Stats", "chart")');
    expect(n).not.toContain("NavigationBarItem");
    expect(n).not.toContain("nativeTabBar");
    expect(n).toMatchSnapshot();
  });
  it("needs no iOS glass bar glue", () => {
    expect(
      keys().some((k) => k.endsWith("GlassTabBar.swift") || k.endsWith("GlassTabBar.kt")),
    ).toBe(false);
  });
  it("a single destination falls back to a plain stack", () => {
    const d = structuredClone(fitlyDrawer);
    d.navigation.tabs = d.navigation.tabs.slice(0, 1);
    const n = [...generate(composeTarget, d)].find(([k]) => k.endsWith("Navigation.kt"))![1];
    expect(n).not.toContain("ModalNavigationDrawer");
    expect(n).toContain("ScreenHost(navigator)");
  });
});

describe("modal screens", () => {
  const nav = (d = fitlyModal) =>
    [...generate(composeTarget, d)].find(([k]) => k.endsWith("Navigation.kt"))![1];
  it("draws a modal route as a bottom sheet over the screen beneath it", () => {
    const n = nav();
    expect(n).toContain('private val modalRoutes = setOf("/filters")');
    expect(n).toContain("ModalBottomSheet(onDismissRequest = { navigator.back() })");
    expect(n).toContain("TabScaffold(navigator) { ScreenHost(base, navigator) }");
    // Each screen reads route params from its own stack entry, even under a modal.
    expect(n).toContain("fun at(entry: Entry): Navigator = Navigator(stack, entry)");
    expect(n).toMatchSnapshot();
  });
  it("projects without a modal generate the simple navigator", () => {
    const n = nav(fitlyFlow);
    expect(n).not.toContain("ModalBottomSheet");
    expect(n).toContain("class Navigator(start: String) {");
    expect(n).toContain("TabScaffold(navigator) { ScreenHost(navigator) }");
  });
  it("works without tabs or a drawer", () => {
    const d = structuredClone(fitly);
    d.screens[1]!.presentation = "modal";
    const n = nav(d);
    expect(n).toContain("ScreenHost(base, navigator)");
    expect(n).not.toContain("TabScaffold(navigator)");
  });
});

describe("guards", () => {
  const nav = (d = fitlyGuard) =>
    [...generate(composeTarget, d)].find(([k]) => k.endsWith("Navigation.kt"))![1];
  it("resolves guarded routes on navigate, selectTab and start", () => {
    const n = nav();
    expect(n).toContain("private fun resolveGuards(route: String): String {");
    expect(n).toContain('"/profile" -> if (!(AppState.signedIn)) "/sign-in" else r');
    expect(n).toContain(
      "val to = resolveGuards(route); stack.add(if (to == route) Entry(route, args) else Entry(to))",
    );
    expect(n).toContain("stack.add(Entry(resolveGuards(route)))");
    expect(n).toContain("mutableStateListOf(Entry(resolveGuards(start)))");
    expect(n).toMatchSnapshot();
  });
  it("projects without guards generate no resolver", () => {
    expect(nav(fitlyFlow)).not.toContain("resolve");
  });
  it("an invalid or non-boolean guard generates nothing", () => {
    for (const when of ["$state.nope +", "1 + 2"]) {
      const d = structuredClone(fitlyGuard);
      d.screens.find((s) => s.id === "scr_profile")!.guard!.when = when;
      expect(nav(d)).not.toContain("resolve");
    }
  });
  it("an unknown redirect screen generates nothing", () => {
    const d = structuredClone(fitlyGuard);
    d.screens.find((s) => s.id === "scr_profile")!.guard!.redirectTo = "scr_missing";
    expect(nav(d)).not.toContain("resolve");
  });
  it("works with modal screens", () => {
    const d = structuredClone(fitlyModal);
    d.state.push({ name: "signedIn", type: "boolean", initial: false });
    d.screens.push(structuredClone(fitlyGuard.screens.find((s) => s.id === "scr_signin")!));
    d.screens.find((s) => s.id === "scr_profile")!.guard = {
      when: "$state.signedIn",
      redirectTo: "scr_signin",
    };
    const n = nav(d);
    expect(n).toContain("class Navigator private constructor(");
    expect(n).toContain("Entry(resolveGuards(start))");
    expect(n).toContain("stack.add(Entry(resolveGuards(route)))");
    expect(n).toContain('"/profile" -> if (!(AppState.signedIn)) "/sign-in" else r');
  });
  it("works with a drawer", () => {
    const d = structuredClone(fitlyDrawer);
    d.state.push({ name: "signedIn", type: "boolean", initial: false });
    const target = d.screens.find((s) => s.id !== d.navigation.startScreen)!;
    target.guard = { when: "$state.signedIn", redirectTo: d.navigation.startScreen };
    const n = nav(d);
    expect(n).toContain("DrawerScaffold(navigator)");
    expect(n).toContain("resolveGuards(route)");
  });
});

describe("deep links", () => {
  const get = (doc: typeof fitlyLinks, suffix: string) =>
    [...generate(composeTarget, doc)].find(([k]) => k.endsWith(suffix))?.[1] ?? "";
  const all = (doc: typeof fitlyLinks) =>
    [...generate(composeTarget, doc)].map(([, c]) => c).join("\n");

  it("registers the scheme on Android, with a single-task activity", () => {
    const m = get(fitlyLinks, "AndroidManifest.xml");
    expect(m).toContain('android:launchMode="singleTask"');
    expect(m).toContain('<action android:name="android.intent.action.VIEW" />');
    expect(m).toContain('<category android:name="android.intent.category.BROWSABLE" />');
    expect(m).toContain('<data android:scheme="fitly" android:host="open" />');
    expect(m).not.toContain("https");
  });
  it("writes one data element per host, or only the scheme when there are none", () => {
    const d = structuredClone(fitlyLinks);
    d.navigation.links = { scheme: "fitly", hosts: ["a", "b.example"] };
    const m = get(d, "AndroidManifest.xml");
    expect(m).toContain('android:host="a"');
    expect(m).toContain('android:host="b.example"');
    d.navigation.links = { scheme: "fitly", hosts: [] };
    const any = get(d, "AndroidManifest.xml");
    expect(any).toContain('<data android:scheme="fitly" />');
    expect(any).not.toContain("android:host");
  });
  it("hands the intent to Links on create and on new intents", () => {
    const a = get(fitlyLinks, "MainActivity.kt");
    expect(a).toContain("Links.pending = intent?.dataString");
    expect(a).toContain("override fun onNewIntent(intent: Intent)");
    expect(a.indexOf("Links.pending = intent?.dataString")).toBeLessThan(a.indexOf("setContent {"));
  });
  it("bakes the matcher and handleLink into Kotlin", () => {
    const l = get(fitlyLinks, "Links.kt");
    expect(l).toContain("object Links");
    expect(l).toContain('private const val SCHEME = "fitly"');
    expect(l).toContain('setOf<String>("open")');
    expect(l).toContain('"/workout/:id"');
    const n = get(fitlyLinks, "Navigation.kt");
    expect(n).toContain("fun handleLink(url: String)");
    expect(n).toContain("resolveGuards(m.first)");
    expect(get(fitlyLinks, "App.kt")).toContain("LaunchedEffect(Links.pending)");
  });
  it("forwards iOS URLs and declares the URL type", () => {
    const y = get(fitlyLinks, "iosApp/project.yml");
    expect(y).toContain('CFBundleURLSchemes: ["fitly"]');
    expect(get(fitlyLinks, "ContentView.swift")).toContain(
      "onOpenURL { url in MainViewControllerKt.openLink(url: url.absoluteString) }",
    );
    expect(get(fitlyLinks, "MainViewController.kt")).toContain("fun openLink(url: String)");
  });
  it("emits none of it without links", () => {
    for (const doc of [fitly, fitlyGuard]) {
      const text = all(doc);
      for (const needle of [
        "Links",
        "handleLink",
        "onOpenURL",
        "CFBundleURLTypes",
        "BROWSABLE",
        "singleTask",
        "onNewIntent",
        "openLink",
      ])
        expect(text).not.toContain(needle);
      expect([...generate(composeTarget, doc).keys()].some((k) => k.endsWith("Links.kt"))).toBe(
        false,
      );
    }
  });
});

describe("deep link settings that skipped the schema", () => {
  it("refuses a host or scheme that could inject markup", () => {
    const bad = structuredClone(fitlyLinks);
    bad.navigation.links = { scheme: "fitly", hosts: ['x" /><intent-filter>'] };
    expect(() => composeTarget.emit(bad)).toThrow(/Invalid deep link/);
    bad.navigation.links = { scheme: "https", hosts: [] };
    expect(() => composeTarget.emit(bad)).toThrow(/Invalid deep link/);
  });
});

describe("REST data sources", () => {
  const out = () => generate(composeTarget, fitlyRest);
  const f = (name: string) => [...out()].find(([k]) => k.endsWith(name))![1];
  it("is deterministic and only emits data files when there are sources", () => {
    expect([...out()]).toEqual([...out()]);
    const plain = [...files().keys()];
    expect(plain.some((k) => k.endsWith("Data.kt") || k.endsWith("BuildSecrets.kt"))).toBe(false);
    expect(out().get("androidApp/src/main/AndroidManifest.xml")).toContain(
      "android.permission.INTERNET",
    );
    expect(files().get("androidApp/src/main/AndroidManifest.xml")).not.toContain("INTERNET");
    expect(files().get("gradle/libs.versions.toml")).not.toContain("ktor");
  });
  it("emits a typed row, a Ktor request with headers, and a state holder", () => {
    const d = f("Data.kt");
    expect(d).toContain("data class MembersRow(");
    expect(d).toContain("val id: Double,");
    expect(d).toContain('client.request("https://jsonplaceholder.typicode.com/users")');
    expect(d).toContain('header("Accept", "application/json")');
    expect(d).toContain("var members by mutableStateOf<UiState<MembersRow>>(UiState.Loading)");
    expect(d).toContain("fun fetchMembers(onSuccess: () -> Unit, onError: () -> Unit)");
  });
  it("never emits a key: the header reads an empty build placeholder", () => {
    expect(f("Data.kt")).toContain('header("X-Api-Key", BuildSecrets.MEMBERS_KEY)');
    expect(f("BuildSecrets.kt")).toContain('const val MEMBERS_KEY: String = ""');
    expect(f("Data.kt")).not.toContain("{{");
    expect(JSON.stringify([...out()])).not.toContain("{{MEMBERS_KEY}}");
  });
  it("walks the items path and reads each field by type", () => {
    const d = structuredClone(fitlyRest);
    d.dataSources[0]!.itemsPath = "data.items";
    const data = [...generate(composeTarget, d)].find(([k]) => k.endsWith("Data.kt"))![1];
    expect(data).toContain('el = el.jsonObject["data"]');
    expect(data).toContain('el = el.jsonObject["items"]');
    expect(data).toContain('name = (o["name"] as? JsonPrimitive)?.contentOrNull ?: ""');
    expect(data).toContain('id = (o["id"] as? JsonPrimitive)?.doubleOrNull ?: 0.0');
  });
  it("a list draws loading, error, empty and rows; a button fetches", () => {
    const s = f("StatsScreen.kt");
    expect(s).toContain("LaunchedEffect(Unit) { Data.loadMembers() }");
    expect(s).toContain("is UiState.Loading -> Text(");
    expect(s).toContain("is UiState.Error ->");
    expect(s).toContain("state.rows.isEmpty()");
    expect(s).toContain("items(state.rows) { item ->");
    expect(s).toContain("Data.fetchMembers({ AppState.lastFetch =");
    expect(s).toContain("(Data.members as? UiState.Success)");
  });
  it("sends a prefixed placeholder, checks the status and rethrows cancellation", () => {
    const d = structuredClone(fitlyRest);
    d.dataSources[0]!.headers = { Authorization: "Bearer {{MEMBERS_KEY}}" };
    const data = [...generate(composeTarget, d)].find(([k]) => k.endsWith("Data.kt"))![1];
    expect(data).toContain('header("Authorization", "Bearer " + BuildSecrets.MEMBERS_KEY)');
    expect(data).toContain("response.status.isSuccess()");
    expect(data).toContain("catch (e: CancellationException)");
    expect(data).toContain("as? JsonPrimitive");
  });
  it("drops header names that are not plain tokens, and escapes the items path", () => {
    const d = structuredClone(fitlyRest);
    d.dataSources[0]!.headers = { 'Bad"Name': "x", Accept: "json" };
    d.dataSources[0]!.itemsPath = 'a"b';
    const data = [...generate(composeTarget, d)].find(([k]) => k.endsWith("Data.kt"))![1];
    expect(data).not.toContain("Bad");
    expect(data).toContain('error("No a\\"b in the response")');
  });
  it("adds Ktor only to the generated project that needs it", () => {
    const toml = out().get("gradle/libs.versions.toml")!;
    expect(toml).toContain('ktor-client-okhttp = { module = "io.ktor:ktor-client-okhttp"');
    const gradle = out().get("shared/build.gradle.kts")!;
    expect(gradle).toContain(
      "androidMain.dependencies { implementation(libs.ktor.client.okhttp) }",
    );
    expect(gradle).toContain("iosMain.dependencies { implementation(libs.ktor.client.darwin) }");
  });
});

describe("forms and validation", () => {
  const out = () => generate(composeTarget, fitlyForm);
  const f = (name: string, m = out()) => [...m].find(([k]) => k.endsWith(name))![1];

  it("is deterministic", () => expect([...out()]).toEqual([...out()]));

  it("renders the form fields, keyboards, errors and a submit button tied to validity", () => {
    const s = f("ProfileScreen.kt");
    expect(s).toContain("value = vm.form_signup_email,");
    expect(s).toContain(
      "onValueChange = { vm.form_signup_email = it; vm.form_signup_email_touched = true }",
    );
    expect(s).toContain(
      "isError = vm.form_signup_email_touched && vm.form_signup_email_problem != null",
    );
    expect(s).toContain(
      "supportingText = { if (vm.form_signup_email_touched) vm.form_signup_email_problem?.let { Text(it) } }",
    );
    expect(s).toContain("keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Email)");
    expect(s).toContain("visualTransformation = PasswordVisualTransformation()");
    expect(s).toContain("import androidx.compose.foundation.text.KeyboardOptions");
    // The submit button runs the form's onSubmit (not its own onClick) and is enabled only when valid.
    expect(s).toContain("enabled = vm.form_signup_valid");
    expect(s).toContain('Data.fetchSignup({ AppState.lastFetch = ("signed up") }');
    expect(s).toContain("vm.form_signup_body()");
  });

  it("keeps the form state and validators in the ViewModel", () => {
    const vm = f("ProfileViewModel.kt");
    expect(vm).toContain('var form_signup_email by mutableStateOf("")');
    expect(vm).toContain('return "Required"');
    expect(vm).toContain('return "Enter a valid email address"');
    expect(vm).toContain('return "At least 8 characters"');
    expect(vm).toContain(
      'if (!(form_signup_confirm == form_signup_password)) return "Passwords do not match"',
    );
    expect(vm).toContain(
      "val form_signup_valid: Boolean get() = form_signup_email_problem == null",
    );
    expect(vm).toContain('"email" to form_signup_email');
    // The shown error is blank until the person has typed in the field.
    expect(vm).toContain('if (form_signup_email_touched) form_signup_email_problem ?: "" else ""');
  });

  it("translates $form expressions to ViewModel members", () => {
    const d = structuredClone(fitlyForm);
    const screen = d.screens.find((x) => x.id === "scr_profile")!;
    const status = screen.root.children.find((c) => c.id === "nd_signup")!.children.at(-1)!;
    // biome-ignore lint/suspicious/noTemplateCurlyInString: expression template, not a JS template
    status.props.text = "=`${$form.signup.email.error}|${$form.signup.email}`";
    screen.root.children.push({
      id: "nd_ok",
      type: "Button",
      name: "Ok",
      props: { label: "x", variant: "filled" },
      events: {},
      children: [],
    });
    const s = f("ProfileScreen.kt", generate(composeTarget, d));
    expect(s).toContain("vm.form_signup_email_error");
    expect(s).toContain("vm.form_signup_email)");
  });

  it("matches validateValue for every validator combination", () => {
    const table: { props: Record<string, PropValue>; bad: string }[] = [
      { props: { required: true }, bad: "" },
      { props: { required: true, message: "Fill me in" }, bad: "" },
      { props: { email: true }, bad: "nope" },
      { props: { email: true, message: "Bad mail" }, bad: "a@b" },
      { props: { min: "5" }, bad: "abc" },
      { props: { min: "5" }, bad: "2" },
      { props: { max: "10" }, bad: "11" },
      { props: { min: "1.5", max: "2.5" }, bad: "1" },
      { props: { min: "1.5", max: "2.5" }, bad: "3" },
      { props: { minLength: "3" }, bad: "ab" },
      { props: { maxLength: "3" }, bad: "abcd" },
      { props: { pattern: "[A-Z]+\\d" }, bad: "abc" },
      { props: { pattern: "[A-Z]+", message: "Caps only" }, bad: "abc" },
      { props: { required: true, email: true, minLength: "3" }, bad: "" },
      { props: { email: true, minLength: "30" }, bad: "a@b.co" },
    ];
    for (const { props, bad } of table) {
      const d = structuredClone(fitlyForm);
      const email = d.screens
        .find((x) => x.id === "scr_profile")!
        .root.children.find((c) => c.id === "nd_signup")!
        .children.find((c) => c.id === "nd_signup_email")!;
      email.props = { placeholder: "e", value: "", field: "email", ...props };
      const vm = f("ProfileViewModel.kt", generate(composeTarget, d));
      const text = validateValue(email.props, bad);
      expect(text, JSON.stringify(props)).not.toBeNull();
      expect(vm, JSON.stringify(props)).toContain(`return ${JSON.stringify(text)}`);
    }
  });

  it("emits the number-range, length and pattern checks in order, after required and email", () => {
    const d = structuredClone(fitlyForm);
    const email = d.screens
      .find((x) => x.id === "scr_profile")!
      .root.children.find((c) => c.id === "nd_signup")!
      .children.find((c) => c.id === "nd_signup_email")!;
    email.props = {
      field: "email",
      required: true,
      email: true,
      min: "1",
      max: "9",
      minLength: "1",
      maxLength: "9",
      pattern: "\\d+",
    };
    const vm = f("ProfileViewModel.kt", generate(composeTarget, d));
    const at = (t: string) => vm.indexOf(t);
    const order = [
      "Required",
      "valid email",
      "Enter a number",
      "at least 1",
      "at most 9",
      "At least 1 ",
      "At most 9 ",
      "expected format",
    ].map(at);
    expect(order.every((n) => n > 0)).toBe(true);
    expect(order).toEqual([...order].sort((a, b) => a - b));
    expect(vm).toContain("v.toDoubleOrNull()?.takeIf");
    expect(vm).toContain('Regex("\\\\d+").matches(v)');
  });

  it("skips a rule that does not compile instead of emitting broken code", () => {
    const d = structuredClone(fitlyForm);
    const confirm = d.screens
      .find((x) => x.id === "scr_profile")!
      .root.children.find((c) => c.id === "nd_signup")!
      .children.find((c) => c.id === "nd_signup_confirm")!;
    confirm.props.rule = "$form.signup.nope ==";
    const vm = f("ProfileViewModel.kt", generate(composeTarget, d));
    expect(vm).not.toContain("Passwords do not match");
    expect(vm).toContain("form_signup_confirm_problem");
  });

  it("sends the form as a JSON body and reads replies leniently", () => {
    const data = f("Data.kt");
    expect(data).toContain("body: Map<String, String>? = null");
    expect(data).toContain("contentType(ContentType.Application.Json)");
    expect(data).toContain(
      "setBody(buildJsonObject { body.forEach { (k, v) -> put(k, v) } }.toString())",
    );
    expect(data).toContain("import io.ktor.client.request.setBody");
    expect(data).toContain("import kotlinx.serialization.json.buildJsonObject");
    expect(data).toContain(
      "fun fetchSignup(onSuccess: () -> Unit, onError: () -> Unit, body: Map<String, String>? = null)",
    );
    expect(data).toContain("loadSignup(body)");
    expect(data).toContain("if (text.isBlank()) return emptyList()");
    expect(data).toContain("(el as? JsonArray ?: JsonArray(listOf(el))).map { row ->");
    // The existing status check and cancellation handling stay.
    expect(data).toContain("response.status.isSuccess()");
    expect(data).toContain("catch (e: CancellationException)");
  });

  it("leaves GET sources without a body parameter", () => {
    const data = f("Data.kt");
    expect(data).toContain("private suspend fun requestMembers(): List<MembersRow>");
    expect(data).toContain("fun fetchMembers(onSuccess: () -> Unit, onError: () -> Unit)");
    expect(data).not.toContain("requestMembers(body");
    expect(data).not.toContain("loadMembers(body");
  });

  it("leaves a plain TextField outside a form as it was", () => {
    const d = structuredClone(fitlyForm);
    // The same field, but with no `field` name, outside any form.
    d.screens
      .find((x) => x.id === "scr_profile")!
      .root.children.push({
        id: "nd_plain",
        type: "TextField",
        name: "Nickname",
        props: { placeholder: "Nick", value: "", keyboard: "email", required: true },
        events: {},
        children: [],
      });
    const s = f("ProfileScreen.kt", generate(composeTarget, d));
    expect(s).toContain(
      'OutlinedTextField(value = vm.nickname, onValueChange = { vm.nickname = it }, placeholder = { Text("Nick") })',
    );
    expect(f("ProfileViewModel.kt", generate(composeTarget, d))).toContain(
      'var nickname by mutableStateOf("")',
    );
    // A project with no forms emits no form code at all.
    for (const [, c] of generate(composeTarget, fitly)) {
      expect(c).not.toContain("_problem");
      expect(c).not.toContain("KeyboardOptions");
    }
  });

  it("holds no secrets and no Pocketloom dependency", () => {
    for (const [k, c] of out()) {
      if (k.endsWith(".kt") && !k.endsWith("BuildSecrets.kt")) expect(c).not.toMatch(/pocketloom/i);
      expect(c).not.toContain("{{");
    }
    expect(f("BuildSecrets.kt")).toContain('const val MEMBERS_KEY: String = ""');
  });
});

describe("forms: hostile and unusual documents", () => {
  const profile = (d: typeof fitlyForm) => d.screens.find((s) => s.id === "scr_profile")!;
  const formNode = (d: typeof fitlyForm) => profile(d).root.children.at(-1)!;
  const vmOf = (d: typeof fitlyForm) =>
    [...generate(composeTarget, d)].find(([k]) => k.endsWith("ProfileViewModel.kt"))![1];

  it("a fractional length limit means the same as in the simulator", () => {
    const d = structuredClone(fitlyForm);
    formNode(d).children[1]!.props.minLength = "2.5";
    formNode(d).children[1]!.props.maxLength = "9.5";
    const vm = vmOf(d);
    expect(vm).toContain("v.length < 3");
    expect(vm).toContain("v.length > 9");
  });
  it("a field with an unusable name is drawn as a plain field, never as a form member", () => {
    const d = structuredClone(fitlyForm);
    formNode(d).children[0]!.props.field = "a b";
    formNode(d).children[1]!.props.field = "valid";
    formNode(d).children[2]!.props.field = "valid";
    const screen = [...generate(composeTarget, d)].find(([k]) =>
      k.endsWith("ProfileScreen.kt"),
    )![1];
    expect(screen).not.toContain("form_signup_a b");
    expect(screen).not.toContain("vm.form_signup_valid =");
    expect(screen).not.toContain("vm.form_signup_valid_touched");
  });
  it("an empty optional field still meets its rule, as in the simulator", () => {
    const d = structuredClone(fitlyForm);
    formNode(d).children[2]!.props.required = false;
    const vm = vmOf(d);
    const start = vm.indexOf("val form_signup_confirm_problem");
    const block = vm.slice(start, vm.indexOf("form_signup_confirm_error", start));
    expect(block).toContain("if (v.isNotEmpty()) {");
    expect(block.indexOf("}")).toBeLessThan(block.indexOf("Passwords do not match"));
    expect(block).not.toContain('if (v.isEmpty()) return "Required"');
  });
  it("leaves out forms and fields whose names would not be valid Kotlin", () => {
    const d = structuredClone(fitlyForm);
    formNode(d).children[0]!.props.field = "my field";
    formNode(d).children[1]!.props.field = "valid";
    formNode(d).children[2]!.props.field = "ok_error";
    const vm = vmOf(d);
    expect(vm).not.toContain("my field");
    expect(vm).not.toContain("form_signup_valid_");
    expect(vm).not.toContain("ok_error");
    const e = structuredClone(fitlyForm);
    formNode(e).props.key = "a-b";
    expect(vmOf(e)).not.toContain("a-b");
    expect(vmOf(e)).not.toContain("form_");
  });
  it("two forms with one key, or names that would join into one member, emit each member once", () => {
    const d = structuredClone(fitlyForm);
    profile(d).root.children.push(structuredClone(formNode(d)));
    const vm = vmOf(d);
    expect(vm.match(/var form_signup_email by/g)).toHaveLength(1);
    // key `a` + field `b_c` and key `a_b` + field `c` are both a_b_c.
    const e = structuredClone(fitlyForm);
    formNode(e).props.key = "a";
    formNode(e).children[0]!.props.field = "b_c";
    const second = structuredClone(formNode(e));
    second.id = "nd_second";
    second.props.key = "a_b";
    second.children.forEach((c, i) => {
      c.id = `nd_second_${i}`;
    });
    second.children[0]!.props.field = "c";
    profile(e).root.children.push(second);
    expect(vmOf(e).match(/var form_a_b_c by/g)).toHaveLength(1);
  });
  it("a pattern Kotlin cannot compile never crashes the app", () => {
    const d = structuredClone(fitlyForm);
    formNode(d).children[0]!.props.pattern = "[a-";
    expect(vmOf(d)).toContain("runCatching { Regex(");
    expect(vmOf(d)).toContain(".getOrDefault(true)");
  });
  it("quotes hostile text in patterns and messages", () => {
    const d = structuredClone(fitlyForm);
    formNode(d).children[0]!.props.pattern = '"; println("x"); "';
    formNode(d).children[0]!.props.message = '$x "quoted" \\';
    const vm = vmOf(d);
    expect(vm).not.toContain('println("x")');
    expect(vm).toContain('\\$x \\"quoted\\"');
  });
});
