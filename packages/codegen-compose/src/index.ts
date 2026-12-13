import {
  type CodegenTarget,
  camel,
  kotlinString,
  pascal,
  uniqueName,
  type VFS,
} from "@pocketloom/codegen-core";
import { getSpec } from "@pocketloom/component-specs";
import {
  dataVars,
  formVars,
  isItemVar,
  itemVars,
  routeParams,
  routeVars,
} from "@pocketloom/expression";
import {
  type Action,
  capabilityInfo,
  type DataSource,
  dataSourceUrl,
  hostProblem,
  limitOf,
  PLACEHOLDER_IN_VALUE,
  type PpmNode,
  type Project,
  resolveTheme,
  type Screen,
  schemeProblem,
  usableForms,
} from "@pocketloom/ppm";
import { compile, stringProp } from "./kotlinExpr";

export const VERSIONS = {
  agp: "9.5.3",
  kotlin: "2.4.21",
  compose: "1.12.2",
  activity: "1.12.0",
  ktor: "3.6.2",
  serialization: "1.13.0",
  coroutines: "1.11.0",
} as const;

const asStr = (v: unknown, d = "") =>
  typeof v === "string" ? v : v === undefined || v === null ? d : String(v);
const asNum = (v: unknown, d = 0) => (typeof v === "number" && Number.isFinite(v) ? v : d);
const kotlinDouble = (n: number) =>
  Number.isFinite(n) ? (Number.isInteger(n) ? `${n}.0` : String(n)) : "0.0";
const argb = (hex: string) => `Color(0xFF${hex.slice(1).toUpperCase()})`;

interface Ctx {
  doc: Project;
  routeOf: Map<string, string>;
  vmFields: string[];
  used: Set<string>;
  /** Keys of the forms on the screen being generated (their state lives in its ViewModel). */
  forms?: Map<string, Set<string>>;
  /** Inside a `Form`: its key and the Kotlin lambda its submit button runs. */
  form?: { key: string; submit: string } | undefined;
}

function action(a: Action, ctx: Ctx): string {
  switch (a.type) {
    case "navigate": {
      const route = kotlinString(ctx.routeOf.get(a.to) ?? "/");
      const params = routeParams(ctx.routeOf.get(a.to) ?? "");
      // Every :param of the target route gets a value; an invalid or missing expression becomes "".
      const args = params.map((p) => {
        const src = a.args?.[p];
        const c = src ? compile(src, ctx.doc, "string") : null;
        return `${kotlinString(p)} to ${c?.ok ? c.expr.code : '""'}`;
      });
      return args.length
        ? `navigator.navigate(${route}, mapOf(${args.join(", ")}))`
        : `navigator.navigate(${route})`;
    }
    case "goBack":
      return "navigator.back()";
    case "setState": {
      const v = ctx.doc.state.find((x) => x.name === a.variable);
      if (!v) return "// setState: unknown variable";
      const c = compile(a.value, ctx.doc, v.type);
      return c.ok ? `AppState.${v.name} = ${c.expr.code}` : `// setState ${v.name}: invalid value`;
    }
    case "fetch": {
      const src = ctx.doc.dataSources.find((d) => d.name === a.source);
      if (!src) return "// fetch: unknown data source";
      const body =
        src.method === "POST" && a.form && ctx.forms?.has(a.form)
          ? `, vm.form_${a.form}_body()`
          : "";
      return `Data.fetch${pascal(src.name)}(${lambda(a.onSuccess, ctx)}, ${lambda(a.onError, ctx)}${body})`;
    }
    case "requestPermission":
      return `Permissions.request(${kotlinString(a.capability.replace(/[^a-z]/g, ""))})`;
  }
}
const lambda = (acts: Action[] | undefined, ctx: Ctx) =>
  `{ ${(acts ?? []).map((a) => action(a, ctx)).join("; ")} }`.replace("{  }", "{ }");

const containsType = (n: PpmNode, type: PpmNode["type"]): boolean =>
  n.type === type || n.children.some((c) => containsType(c, type));

function node(n: PpmNode, ind: string, ctx: Ctx, isRoot = false): string[] {
  const spec = getSpec(n.type);
  const p = n.props;
  const i2 = `${ind}    `;
  const kids = () => n.children.flatMap((c) => node(c, i2, ctx));
  const theme = resolveTheme(ctx.doc.theme.tokens, "light");
  /** Sizes are baked in with the theme's spacing and text scale, so generated code needs no runtime theme lookup. */
  const sp = (v: number) => Math.round(v * theme.spacing * 100) / 100;
  const pad = sp(asNum(p.padding));
  // Edge-to-edge: the root consumes system insets once. A leading M3 TopAppBar already pads the top.
  const rootInsets = !isRoot
    ? ""
    : n.children[0]?.type === "TopAppBar"
      ? ".windowInsetsPadding(WindowInsets.safeDrawing.only(WindowInsetsSides.Horizontal + WindowInsetsSides.Bottom))"
      : ".windowInsetsPadding(WindowInsets.safeDrawing)";
  const mod = (extra = "") =>
    `Modifier${isRoot ? `.fillMaxSize()${rootInsets}` : ""}${extra}${pad ? `.padding(${pad}.dp)` : ""}`;
  const gap = sp(asNum(p.gap, 8));
  switch (n.type) {
    case "Form": {
      const key = asStr(p.key);
      const inner: Ctx = {
        ...ctx,
        form: key ? { key, submit: lambda(n.events.onSubmit, ctx) } : undefined,
      };
      return [
        `${ind}Column(modifier = ${mod()}, verticalArrangement = Arrangement.spacedBy(${gap}.dp)) {`,
        ...n.children.flatMap((c) => node(c, i2, inner)),
        `${ind}}`,
      ];
    }
    case "Column":
    case "Row":
      return [
        `${ind}${spec.compose.fn}(modifier = ${mod()}, ${n.type === "Column" ? "verticalArrangement" : "horizontalArrangement"} = Arrangement.spacedBy(${gap}.dp)) {`,
        ...kids(),
        `${ind}}`,
      ];
    case "Box":
    case "Card":
      return [
        `${ind}${spec.compose.fn}(modifier = ${mod()}${n.type === "Card" && theme.elevation > 0 ? `, elevation = CardDefaults.cardElevation(defaultElevation = ${theme.elevation}.dp)` : ""}) {`,
        ...kids(),
        `${ind}}`,
      ];
    case "List": {
      const source = typeof p.source === "string" ? p.source : "";
      const col = source ? ctx.doc.collections.find((c) => c.name === source) : undefined;
      const tpl = n.children[0];
      const ds = source && !col ? ctx.doc.dataSources.find((d) => d.name === source) : undefined;
      if (ds && tpl) {
        // A REST source: load when the list first shows, then draw loading, error, empty or the rows.
        const inner: Ctx = {
          ...ctx,
          doc: {
            ...ctx.doc,
            state: [...ctx.doc.state.filter((v) => !isItemVar(v.name)), ...itemVars(ds.fields)],
          },
        };
        const st = `Data.${ds.name}`;
        return [
          `${ind}LaunchedEffect(Unit) { Data.load${pascal(ds.name)}() }`,
          `${ind}when (val state = ${st}) {`,
          `${i2}is UiState.Loading -> Text("Loading…")`,
          `${i2}is UiState.Error -> Text("Could not load: " + state.message)`,
          `${i2}is UiState.Success -> if (state.rows.isEmpty()) Text("Nothing here yet") else LazyColumn(verticalArrangement = Arrangement.spacedBy(${gap}.dp)) {`,
          `${i2}    items(state.rows) { item ->`,
          ...node(tpl, `${i2}        `, inner),
          `${i2}    }`,
          `${i2}}`,
          `${ind}}`,
        ];
      }
      if (col && tpl) {
        // One item per mock row; inside the template `$item.<field>` is the lambda's `item`.
        const inner: Ctx = {
          ...ctx,
          doc: {
            ...ctx.doc,
            state: [...ctx.doc.state.filter((v) => !isItemVar(v.name)), ...itemVars(col.fields)],
          },
        };
        return [
          `${ind}LazyColumn(verticalArrangement = Arrangement.spacedBy(${gap}.dp)) {`,
          `${i2}items(MockData.${col.name}) { item ->`,
          ...node(tpl, `${i2}    `, inner),
          `${i2}}`,
          `${ind}}`,
        ];
      }
      return [
        `${ind}LazyColumn(verticalArrangement = Arrangement.spacedBy(${gap}.dp)) {`,
        ...n.children.flatMap((c) => [`${i2}item {`, ...node(c, `${i2}    `, ctx), `${i2}}`]),
        `${ind}}`,
      ];
    }
    case "Text":
      return [
        `${ind}Text(text = ${stringProp(p.text, ctx.doc)}, fontSize = ${Math.round(asNum(p.size, 16) * theme.textScale * 100) / 100}.sp)`,
      ];
    case "Button": {
      const comp =
        p.variant === "outlined"
          ? "OutlinedButton"
          : p.variant === "text"
            ? "TextButton"
            : "Button";
      if (p.submit === true && ctx.form && ctx.forms?.has(ctx.form.key))
        return [
          `${ind}${comp}(onClick = ${ctx.form.submit}, enabled = vm.form_${ctx.form.key}_valid) { Text(${stringProp(p.label, ctx.doc)}) }`,
        ];
      return [
        `${ind}${comp}(onClick = ${lambda(n.events.onClick, ctx)}) { Text(${stringProp(p.label, ctx.doc)}) }`,
      ];
    }
    case "TextField": {
      const field = asStr(p.field);
      if (field && ctx.form && ctx.forms?.get(ctx.form.key)?.has(n.id)) {
        const m = `vm.form_${ctx.form.key}_${field}`;
        const kb = { email: "Email", number: "Number", password: "Password" }[asStr(p.keyboard)];
        return [
          `${ind}OutlinedTextField(`,
          `${i2}value = ${m},`,
          `${i2}onValueChange = { ${m} = it; ${m}_touched = true },`,
          `${i2}placeholder = { Text(${stringProp(p.placeholder, ctx.doc)}) },`,
          `${i2}singleLine = true,`,
          `${i2}isError = ${m}_touched && ${m}_problem != null,`,
          `${i2}supportingText = { if (${m}_touched) ${m}_problem?.let { Text(it) } },`,
          ...(kb
            ? [`${i2}keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.${kb}),`]
            : []),
          ...(kb === "Password"
            ? [`${i2}visualTransformation = PasswordVisualTransformation(),`]
            : []),
          `${ind})`,
        ];
      }
      const f = uniqueName(camel(n.name), ctx.used);
      ctx.vmFields.push(`    var ${f} by mutableStateOf(${kotlinString(asStr(p.value))})`);
      return [
        `${ind}OutlinedTextField(value = vm.${f}, onValueChange = { vm.${f} = it }, placeholder = { Text(${stringProp(p.placeholder, ctx.doc)}) })`,
      ];
    }
    case "Switch": {
      const f = uniqueName(camel(n.name), ctx.used);
      ctx.vmFields.push(`    var ${f} by mutableStateOf(${p.checked === true})`);
      return [`${ind}Switch(checked = vm.${f}, onCheckedChange = { vm.${f} = it })`];
    }
    case "TopAppBar":
      return [`${ind}TopAppBar(title = { Text(${stringProp(p.title, ctx.doc)}) })`];
    case "Spacer":
      return [`${ind}Spacer(modifier = Modifier.size(${sp(asNum(p.size, 8))}.dp))`];
    case "Divider":
      return [`${ind}HorizontalDivider()`];
    case "Icon":
      return [`${ind}Text(text = "•") // icon: ${asStr(p.name).replace(/[^A-Za-z0-9_-]/g, "")}`];
    case "Image":
      return [`${ind}Text(text = ${kotlinString(asStr(p.alt, "image"))}) // image placeholder`];
    case "BottomNav":
      return [`${ind}NavigationBar { }`];
  }
}

const IMPORTS = [
  "androidx.compose.foundation.layout.*",
  "androidx.compose.foundation.lazy.LazyColumn",
  "androidx.compose.material3.*",
  "androidx.compose.runtime.*",
  "androidx.compose.ui.Modifier",
  "androidx.compose.ui.unit.dp",
  "androidx.compose.ui.unit.sp",
  "androidx.compose.foundation.lazy.items",
];

const EMAIL_RE = "^[^\\s@]+@[^\\s@.]+(\\.[^\\s@.]+)+$";

/**
 * The ViewModel members of one form: per field its text, a touched flag (set on the first edit), the first
 * failing validator as `_problem` (null when fine) and the text shown under the field as `_error`; per form
 * `valid` and the JSON body a fetch sends. The failure texts are the ones `validateValue` in the ppm package
 * defines, written out as straight-line code. A rule that does not compile is skipped (lint reports it).
 */
function formMembers(form: ReturnType<typeof usableForms>[number], screenDoc: Project): string[] {
  // A rule runs inside the ViewModel, which cannot see route arguments, list rows or data sources.
  const doc: Project = {
    ...screenDoc,
    state: screenDoc.state.filter((v) => !/^(route|item|data)\./.test(v.name)),
  };
  const k = form.key;
  const out: string[] = [];
  const names = form.fields.map((f) => f.name);
  form.fields.forEach((f, i) => {
    if (names.indexOf(f.name) !== i) return; // a repeated field name keeps its first field
    const m = `form_${k}_${f.name}`;
    const p = f.props;
    const custom = asStr(p.message);
    const fail = (text: string) => kotlinString(custom || text);
    out.push(
      `    var ${m} by mutableStateOf(${kotlinString(asStr(p.value))})`,
      `    var ${m}_touched by mutableStateOf(false)`,
      `    val ${m}_problem: String?`,
      "        get() {",
      `            val v = ${m}`,
      ...(p.required === true
        ? [`            if (v.isEmpty()) return ${fail("Required")}`]
        : ["            if (v.isNotEmpty()) {"]),
    );
    const checkStart = out.length;
    if (p.email === true)
      out.push(
        `            if (!Regex(${kotlinString(EMAIL_RE)}).matches(v)) return ${fail("Enter a valid email address")}`,
      );
    const lo = limitOf(p.min);
    const hi = limitOf(p.max);
    if (lo !== null || hi !== null) {
      out.push(
        `            val n = v.toDoubleOrNull()?.takeIf { Regex(${kotlinString("-?\\d+(\\.\\d+)?")}).matches(v) } ?: return ${fail("Enter a number")}`,
      );
      if (lo !== null)
        out.push(
          `            if (n < ${kotlinDouble(lo)}) return ${fail(`Must be at least ${lo}`)}`,
        );
      if (hi !== null)
        out.push(
          `            if (n > ${kotlinDouble(hi)}) return ${fail(`Must be at most ${hi}`)}`,
        );
    }
    const min = limitOf(p.minLength);
    if (min !== null)
      out.push(
        `            if (v.length < ${Math.ceil(min)}) return ${fail(`At least ${min} characters`)}`,
      );
    const max = limitOf(p.maxLength);
    if (max !== null)
      out.push(
        `            if (v.length > ${Math.floor(max)}) return ${fail(`At most ${max} characters`)}`,
      );
    const pat = asStr(p.pattern);
    if (pat)
      out.push(
        `            if (!runCatching { Regex(${kotlinString(pat)}).matches(v) }.getOrDefault(true)) return ${fail("Does not match the expected format")}`,
      );
    // An empty optional field skips the checks above but still meets the rule, as in the simulator.
    if (p.required !== true) {
      for (let j = checkStart; j < out.length; j++) out[j] = `    ${out[j]}`;
      out.push("            }");
    }
    const rule = asStr(p.rule).trim();
    if (rule) {
      const c = compile(rule, doc, "boolean", "rule");
      if (c.ok)
        out.push(
          `            if (!${c.expr.code}) return ${kotlinString(asStr(p.ruleMessage).trim() || "Does not meet the rule")}`,
        );
    }
    out.push(
      "            return null",
      "        }",
      `    val ${m}_error: String get() = if (${m}_touched) ${m}_problem ?: "" else ""`,
    );
  });
  const uniq = names.filter((n, i) => names.indexOf(n) === i);
  out.push(
    `    val form_${k}_valid: Boolean get() = ${uniq.length ? uniq.map((n) => `form_${k}_${n}_problem == null`).join(" && ") : "true"}`,
    `    fun form_${k}_body(): Map<String, String> = mapOf(${uniq.map((n) => `${kotlinString(n)} to form_${k}_${n}`).join(", ")})`,
  );
  return out;
}

function screenFiles(doc: Project, s: Screen, name: string, ctx0: Ctx, out: VFS, base: string) {
  const forms = usableForms(doc).filter((f) => f.screenId === s.id);
  const formState = forms.flatMap((f) =>
    formVars(
      f.key,
      f.fields.map((x) => ({ name: x.name, value: "", error: "" })),
      true,
    ),
  );
  const ctx: Ctx = {
    ...ctx0,
    doc: { ...ctx0.doc, state: [...ctx0.doc.state, ...formState] },
    vmFields: [],
    used: new Set(),
    forms: new Map(forms.map((f) => [f.key, new Set(f.fields.map((x) => x.nodeId))])),
  };
  const body = node(s.root, "        ", ctx, true);
  const pkg = doc.appId;
  const hasForm = forms.length > 0;
  const hasKeyboard = forms.some((f) =>
    f.fields.some((x) => ["email", "number", "password"].includes(asStr(x.props.keyboard))),
  );
  const hasPassword = forms.some((f) =>
    f.fields.some((x) => asStr(x.props.keyboard) === "password"),
  );
  out.set(
    `${base}/viewmodel/${name}ViewModel.kt`,
    [
      `package ${pkg}.viewmodel`,
      "",
      "import androidx.compose.runtime.getValue",
      "import androidx.compose.runtime.mutableStateOf",
      "import androidx.compose.runtime.setValue",
      ...(hasForm ? [`import ${pkg}.AppState`, `import ${pkg}.fmt`] : []),
      "",
      `class ${name}ViewModel {`,
      ...ctx.vmFields,
      ...forms.flatMap((f) => formMembers(f, ctx.doc)),
      "}",
    ].join("\n"),
  );
  out.set(
    `${base}/screens/${name}Screen.kt`,
    [
      `package ${pkg}.screens`,
      "",
      ...IMPORTS.map((i) => `import ${i}`),
      ...(hasKeyboard
        ? [
            "import androidx.compose.foundation.text.KeyboardOptions",
            "import androidx.compose.ui.text.input.KeyboardType",
          ]
        : []),
      ...(hasPassword
        ? ["import androidx.compose.ui.text.input.PasswordVisualTransformation"]
        : []),
      `import ${pkg}.AppState`,
      ...(doc.collections.length ? [`import ${pkg}.MockData`] : []),
      ...(doc.dataSources.length ? [`import ${pkg}.Data`, `import ${pkg}.UiState`] : []),
      `import ${pkg}.Permissions`,
      `import ${pkg}.fmt`,
      `import ${pkg}.Navigator`,
      `import ${pkg}.viewmodel.${name}ViewModel`,
      "",
      "@OptIn(ExperimentalMaterial3Api::class)",
      "@Composable",
      `fun ${name}Screen(navigator: Navigator, vm: ${name}ViewModel = remember { ${name}ViewModel() }) {`,
      ...body.map((l) => l.slice(4)),
      "}",
    ].join("\n"),
  );
}

const kotlinType = (t: "string" | "number" | "boolean") =>
  t === "string" ? "String" : t === "number" ? "Double" : "Boolean";

/** Mock collections as typed rows plus the sample data itself. Replace `MockData` with a real source later. */
function mockData(doc: Project, pkg: string): string {
  const value = (t: "string" | "number" | "boolean", v: unknown) =>
    t === "string"
      ? kotlinString(typeof v === "string" ? v : "")
      : t === "number"
        ? kotlinDouble(typeof v === "number" ? v : 0)
        : String(v === true);
  return [
    `package ${pkg}`,
    "",
    "/** Sample data entered in the editor. Lists read it through `MockData.<name>`. */",
    ...doc.collections.flatMap((c) => [
      `data class ${pascal(c.name)}Row(`,
      ...c.fields.map((f) => `    val ${f.name}: ${kotlinType(f.type)},`),
      ")",
      "",
    ]),
    "object MockData {",
    ...doc.collections.flatMap((c) => [
      `    val ${c.name}: List<${pascal(c.name)}Row> = listOf(`,
      ...c.rows.map(
        (r) =>
          `        ${pascal(c.name)}Row(${c.fields.map((f) => `${f.name} = ${value(f.type, r[f.name])}`).join(", ")}),`,
      ),
      "    )",
    ]),
    "}",
  ].join("\n");
}

/** Header values ending in a `{{NAME}}` placeholder (after any literal prefix) read `BuildSecrets.NAME`. */
const secretNames = (doc: Project): string[] => [
  ...new Set(
    doc.dataSources.flatMap((d) =>
      Object.values(d.headers).flatMap((v) => PLACEHOLDER_IN_VALUE.exec(v)?.[2] ?? []),
    ),
  ),
];
const HEADER_OK = /^[A-Za-z0-9-]+$/;
const IDENT_OK = /^[A-Za-z_][A-Za-z0-9_]*$/;

/** Empty placeholders for the keys a data source needs. The document never holds a key, and neither does this file in git. */
function buildSecretsSource(doc: Project, pkg: string): string {
  return [
    `package ${pkg}`,
    "",
    "/**",
    " * Keys and tokens the data sources send. Pocketloom never stores them: fill the values in locally and keep",
    " * them out of version control (or load them from your build system instead).",
    " */",
    "object BuildSecrets {",
    ...secretNames(doc).map((n) => `    const val ${n}: String = "" // TODO: set ${n}`),
    "}",
  ].join("\n");
}

/** Typed rows, a Ktor request per REST data source, and the loading, error and success states lists draw. */
function dataSourcesSource(doc: Project, pkg: string): string {
  const parse = (t: "string" | "number" | "boolean", key: string) =>
    t === "string"
      ? `(o[${kotlinString(key)}] as? JsonPrimitive)?.contentOrNull ?: ""`
      : t === "number"
        ? `(o[${kotlinString(key)}] as? JsonPrimitive)?.doubleOrNull ?: 0.0`
        : `(o[${kotlinString(key)}] as? JsonPrimitive)?.booleanOrNull ?: false`;
  const one = (d: DataSource): string[] => {
    const P = pascal(d.name);
    // Documents can bypass the commands, so names that are not plain identifiers are dropped here too.
    const hdr = Object.entries(d.headers)
      .filter(([k]) => HEADER_OK.test(k))
      .map(([k, v]) => {
        const m = PLACEHOLDER_IN_VALUE.exec(v);
        return m
          ? `        header(${kotlinString(k)}, ${m[1] ? `${kotlinString(m[1])} + ` : ""}BuildSecrets.${m[2]})`
          : `        header(${kotlinString(k)}, ${kotlinString(v)})`;
      });
    const fields = d.fields.filter((f) => IDENT_OK.test(f.name));
    const path = d.itemsPath ? d.itemsPath.split(".") : [];
    const post = d.method === "POST";
    return [
      `data class ${P}Row(`,
      ...fields.map((f) => `    val ${f.name}: ${kotlinType(f.type)},`),
      ")",
      "",
      `private suspend fun request${P}(${post ? "body: Map<String, String>? = null" : ""}): List<${P}Row> {`,
      `    val response = client.request(${kotlinString(dataSourceUrl(d))}) {`,
      `        method = HttpMethod.${post ? "Post" : "Get"}`,
      ...hdr,
      ...(post
        ? [
            "        if (body != null) {",
            "            contentType(ContentType.Application.Json)",
            "            setBody(buildJsonObject { body.forEach { (k, v) -> put(k, v) } }.toString())",
            "        }",
          ]
        : []),
      "    }",
      '    if (!response.status.isSuccess()) error("HTTP " + response.status.value)',
      "    val text = response.bodyAsText()",
      "    if (text.isBlank()) return emptyList()",
      `    ${path.length ? "var" : "val"} el: JsonElement = Json.parseToJsonElement(text)`,
      ...path.map(
        (k) =>
          `    el = el.jsonObject[${kotlinString(k)}] ?: error(${kotlinString(`No ${k} in the response`)})`,
      ),
      // With no items path, a single JSON object (a typical POST reply) is one row.
      path.length
        ? "    return el.jsonArray.map { row ->"
        : "    return (el as? JsonArray ?: JsonArray(listOf(el))).map { row ->",
      "        val o = row as? JsonObject ?: JsonObject(emptyMap())",
      `        ${P}Row(${fields.map((f) => `${f.name} = ${parse(f.type, f.name)}`).join(", ")})`,
      "    }",
      "}",
      "",
    ];
  };
  const anyPost = doc.dataSources.some((d) => d.method === "POST");
  return [
    `package ${pkg}`,
    "",
    "import androidx.compose.runtime.getValue",
    "import androidx.compose.runtime.mutableStateOf",
    "import androidx.compose.runtime.setValue",
    "import io.ktor.client.HttpClient",
    "import io.ktor.client.request.header",
    "import io.ktor.client.request.request",
    "import io.ktor.client.statement.bodyAsText",
    ...(anyPost
      ? [
          "import io.ktor.client.request.setBody",
          "import io.ktor.http.ContentType",
          "import io.ktor.http.contentType",
        ]
      : []),
    "import io.ktor.http.HttpMethod",
    "import io.ktor.http.isSuccess",
    "import kotlinx.coroutines.CancellationException",
    "import kotlinx.coroutines.CoroutineScope",
    "import kotlinx.coroutines.Dispatchers",
    "import kotlinx.coroutines.SupervisorJob",
    "import kotlinx.coroutines.launch",
    "import kotlinx.serialization.json.Json",
    "import kotlinx.serialization.json.JsonArray",
    "import kotlinx.serialization.json.JsonElement",
    "import kotlinx.serialization.json.booleanOrNull",
    "import kotlinx.serialization.json.contentOrNull",
    "import kotlinx.serialization.json.doubleOrNull",
    "import kotlinx.serialization.json.JsonObject",
    "import kotlinx.serialization.json.JsonPrimitive",
    "import kotlinx.serialization.json.jsonArray",
    "import kotlinx.serialization.json.jsonObject",
    ...(anyPost
      ? [
          "import kotlinx.serialization.json.buildJsonObject",
          "import kotlinx.serialization.json.put",
        ]
      : []),
    "",
    "/** What a list bound to a data source shows: a spinner, the failure, or the rows (possibly none). */",
    "sealed interface UiState<out T> {",
    "    data object Loading : UiState<Nothing>",
    "    data class Error(val message: String) : UiState<Nothing>",
    "    data class Success<T>(val rows: List<T>) : UiState<T>",
    "}",
    "",
    "private val client = HttpClient()",
    "",
    ...doc.dataSources.flatMap(one),
    "/** One state holder and loader per data source. `fetch...` is what the Fetch action calls. */",
    "object Data {",
    "    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main)",
    ...doc.dataSources.flatMap((d) => {
      const P = pascal(d.name);
      const post = d.method === "POST";
      return [
        `    var ${d.name} by mutableStateOf<UiState<${P}Row>>(UiState.Loading)`,
        `    suspend fun load${P}(${post ? "body: Map<String, String>? = null" : ""}): Boolean {`,
        `        ${d.name} = UiState.Loading`,
        "        return try {",
        `            ${d.name} = UiState.Success(request${P}(${post ? "body" : ""}))`,
        "            true",
        "        } catch (e: CancellationException) {",
        "            throw e",
        "        } catch (e: Exception) {",
        `            ${d.name} = UiState.Error(e.message ?: "request failed")`,
        "            false",
        "        }",
        "    }",
        `    fun fetch${P}(onSuccess: () -> Unit, onError: () -> Unit${post ? ", body: Map<String, String>? = null" : ""}) {`,
        `        scope.launch { if (load${P}(${post ? "body" : ""})) onSuccess() else onError() }`,
        "    }",
      ];
    }),
    "}",
  ].join("\n");
}

/** Text for an iOS usage-description key: the capability's reason, or a plain fallback. */
const reasonFor = (doc: Project, id: string, fallback: string): string =>
  doc.capabilities.find((c) => c.id === id)?.reason?.trim() || fallback;

/** The Xcode host (xcodegen), its Info.plist strings, and the iOS side of "Ask for permission". */
function iosFiles(doc: Project, pkg: string, out: VFS) {
  const on = new Set(doc.capabilities.filter((c) => c.enabled).map((c) => c.id));
  const plist: [string, string][] = doc.capabilities
    .filter((c) => c.enabled && capabilityInfo(c.id).iosKey)
    .map((c) => {
      const info = capabilityInfo(c.id);
      return [
        info.iosKey as string,
        reasonFor(doc, c.id, `This app uses ${info.label.toLowerCase()}.`),
      ];
    });
  const display = JSON.stringify([...doc.name].filter((ch) => ch.charCodeAt(0) >= 32).join(""));
  out.set(
    "iosApp/project.yml",
    [
      "name: iosApp",
      "options:",
      `  bundleIdPrefix: ${pkg.split(".").slice(0, -1).join(".") || pkg}`,
      '  deploymentTarget: { iOS: "16.0" }',
      "settings:",
      "  base:",
      '    SWIFT_VERSION: "5.0"',
      "    ENABLE_USER_SCRIPT_SANDBOXING: NO",
      "targets:",
      "  iosApp:",
      "    type: application",
      "    platform: iOS",
      "    sources: [iosApp]",
      "    info:",
      "      path: iosApp/Info.plist",
      "      properties:",
      `        CFBundleDisplayName: ${display}`,
      "        UILaunchScreen: {}",
      "        CADisableMinimumFrameDurationOnPhone: true",
      ...plist.map(([k, v]) => `        ${k}: ${JSON.stringify(v)}`),
      ...(on.has("push") || on.has("notifications")
        ? ["        UIBackgroundModes: [remote-notification]"]
        : []),
      ...(doc.navigation.links
        ? [
            `        CFBundleURLTypes: [{CFBundleURLName: ${JSON.stringify(pkg)}, CFBundleURLSchemes: [${JSON.stringify(doc.navigation.links.scheme)}]}]`,
          ]
        : []),
      "    settings:",
      "      base:",
      `        PRODUCT_BUNDLE_IDENTIFIER: ${pkg}`,
      "        GENERATE_INFOPLIST_FILE: NO",
      '        FRAMEWORK_SEARCH_PATHS: "$(inherited) $(SRCROOT)/../shared/build/xcode-frameworks/$(CONFIGURATION)/$(SDK_NAME)"',
      '        OTHER_LDFLAGS: "$(inherited) -framework Shared"',
      "    preBuildScripts:",
      "      - name: Build Kotlin framework",
      "        basedOnDependencyAnalysis: false",
      "        script: |",
      '          cd "$SRCROOT/.."',
      "          ./gradlew :shared:embedAndSignAppleFrameworkForXcode",
    ].join("\n"),
  );
  out.set(
    "iosApp/iosApp/iOSApp.swift",
    "import SwiftUI\n\n@main\nstruct iOSApp: App {\n    var body: some Scene {\n        WindowGroup { ContentView() }\n    }\n}\n",
  );
  out.set(
    "iosApp/iosApp/ContentView.swift",
    [
      "import SwiftUI",
      "import Shared",
      "",
      "struct ComposeView: UIViewControllerRepresentable {",
      "    func makeUIViewController(context: Context) -> UIViewController {",
      tabbed(doc)
        ? "        MainViewControllerKt.MainViewController(glassTabBars: GlassTabBarHostImpl())"
        : "        MainViewControllerKt.MainViewController()",
      "    }",
      "    func updateUIViewController(_ uiViewController: UIViewController, context: Context) {}",
      "}",
      "",
      "struct ContentView: View {",
      "    var body: some View {",
      "        // Compose draws edge to edge and handles insets itself.",
      doc.navigation.links
        ? "        ComposeView().ignoresSafeArea().onOpenURL { url in MainViewControllerKt.openLink(url: url.absoluteString) }"
        : "        ComposeView().ignoresSafeArea()",
      "    }",
      "}",
      "",
    ].join("\n"),
  );
  if (tabbed(doc)) out.set("iosApp/iosApp/GlassTabBar.swift", GLASS_TAB_BAR_SWIFT);
  const asks: string[] = [];
  const imports = new Set<string>();
  if (on.has("camera")) {
    imports.add("platform.AVFoundation.AVCaptureDevice");
    imports.add("platform.AVFoundation.AVMediaTypeVideo");
    imports.add("platform.AVFoundation.requestAccessForMediaType");
    asks.push(
      '            "camera" -> AVCaptureDevice.requestAccessForMediaType(AVMediaTypeVideo) { _ -> }',
    );
  }
  if (on.has("location")) {
    imports.add("platform.CoreLocation.CLLocationManager");
    asks.push('            "location" -> locationManager.requestWhenInUseAuthorization()');
  }
  if (on.has("push") || on.has("notifications")) {
    imports.add("platform.UserNotifications.UNAuthorizationOptionAlert");
    imports.add("platform.UserNotifications.UNAuthorizationOptionBadge");
    imports.add("platform.UserNotifications.UNAuthorizationOptionSound");
    imports.add("platform.UserNotifications.UNUserNotificationCenter");
    asks.push(
      '            "push", "notifications" -> UNUserNotificationCenter.currentNotificationCenter()',
      "                .requestAuthorizationWithOptions(UNAuthorizationOptionAlert or UNAuthorizationOptionBadge or UNAuthorizationOptionSound) { _, _ -> }",
    );
  }
  out.set(
    `shared/src/iosMain/kotlin/${pkg.replace(/\./g, "/")}/IosPermissions.kt`,
    [
      `package ${pkg}`,
      "",
      ...[...imports].sort().map((i) => `import ${i}`),
      ...(imports.size ? [""] : []),
      "/** iOS side of `Ask for permission` actions. Usage strings live in iosApp/project.yml. */",
      ...(on.has("location") ? ["private val locationManager = CLLocationManager()", ""] : []),
      "fun installIosPermissions() {",
      "    Permissions.handler = { capability ->",
      "        when (capability) {",
      ...asks,
      "            else -> {}",
      "        }",
      "    }",
      "}",
      "",
    ].join("\n"),
  );
}

/** Tab navigation applies when it is selected and at least two tabs exist. */
const tabbed = (doc: Project): boolean =>
  doc.navigation.type === "tabs" && doc.navigation.tabs.length >= 2;

/** Any screen that opens as a sheet over the one beneath it. */
const hasModal = (doc: Project): boolean => doc.screens.some((s) => s.presentation === "modal");

/** The navigation host when some screens are modal: a modal route is drawn as a bottom sheet over the previous entry. */
function modalHostSource(
  doc: Project,
  names: Map<string, string>,
  tabs: boolean,
  drawer: boolean,
): string[] {
  const modalRoutes = doc.screens
    .filter((s) => s.presentation === "modal")
    .map((s) => kotlinString(s.route));
  const wrap = tabs ? "TabScaffold" : drawer ? "DrawerScaffold" : "";
  return [
    `private val modalRoutes = setOf(${modalRoutes.join(", ")})`,
    "",
    "@OptIn(ExperimentalMaterial3Api::class)",
    "@Composable",
    "fun AppNavHost(navigator: Navigator) {",
    "    val top = navigator.stack.last()",
    "    val isModal = top.route in modalRoutes && navigator.stack.size > 1",
    "    val base = if (isModal) navigator.stack[navigator.stack.size - 2] else top",
    ...(wrap
      ? [`    ${wrap}(navigator) { ScreenHost(base, navigator) }`]
      : ["    ScreenHost(base, navigator)"]),
    "    if (isModal) {",
    "        ModalBottomSheet(onDismissRequest = { navigator.back() }) { ScreenHost(top, navigator) }",
    "    }",
    "}",
    "",
    "@Composable",
    "private fun ScreenHost(entry: Navigator.Entry, navigator: Navigator) {",
    "    val nav = navigator.at(entry)",
    "    when (entry.route) {",
    ...doc.screens.map((s) => `        ${kotlinString(s.route)} -> ${names.get(s.id)}Screen(nav)`),
    "        else -> {}",
    "    }",
    "}",
  ];
}

/** Guarded screens as `when` branches: a valid boolean condition and an existing redirect screen. Others let people through. */
function guardBranches(doc: Project): string[] {
  const out: string[] = [];
  for (const s of doc.screens) {
    const g = s.guard;
    const to = g ? doc.screens.find((x) => x.id === g.redirectTo) : undefined;
    if (!g || !to) continue;
    const c = compile(g.when, doc, "boolean");
    if (!c.ok) continue;
    out.push(
      `            ${kotlinString(s.route)} -> if (!(${c.expr.code})) ${kotlinString(to.route)} else r`,
    );
  }
  return out;
}

/** Screen guards, checked on arrival: while a condition is false, arrival moves to the redirect (at most 8 hops). */
function guardSource(doc: Project): string[] {
  const branches = guardBranches(doc);
  if (!branches.length) return [];
  return [
    "private fun resolveGuards(route: String): String {",
    "    var r = route",
    "    repeat(8) {",
    "        val next = when (r) {",
    ...branches,
    "            else -> r",
    "        }",
    "        if (next == r) return r",
    "        r = next",
    "    }",
    "    return r",
    "}",
    "",
  ];
}

/** Adds the entry the Swift host calls from `onOpenURL` (as `MainViewControllerKt.openLink(url:)`) when links are on. */
function withIosLink(doc: Project, pkg: string, source: string): string {
  if (!doc.navigation.links) return source;
  return `import ${pkg}.Links\n${source}\n/** Called from the Swift host's onOpenURL. */\nfun openLink(url: String) { Links.pending = url }\n`;
}

/** Common Kotlin that turns an incoming link into a screen route plus params. The configured scheme and routes are baked in. */
function linksSource(doc: Project, pkg: string): string {
  const l = doc.navigation.links!;
  const hosts = l.hosts.map(kotlinString).join(", ");
  const routes = doc.screens.map((s) => kotlinString(s.route)).join(", ");
  return [
    `package ${pkg}`,
    "",
    "import androidx.compose.runtime.getValue",
    "import androidx.compose.runtime.mutableStateOf",
    "import androidx.compose.runtime.setValue",
    "",
    "/** Deep links. Link text is untrusted input: it is only ever matched against the routes below. */",
    "object Links {",
    "    /** The last link received from the system, until the app has handled it. */",
    "    var pending: String? by mutableStateOf(null)",
    "",
    `    private const val SCHEME = ${kotlinString(l.scheme)}`,
    `    private val HOSTS = setOf<String>(${hosts})`,
    `    private val ROUTES = listOf<String>(${routes})`,
    "",
    "    private fun segments(path: String): List<String> = path.split('/').filter { it.isNotEmpty() }",
    "",
    "    /** Percent-decoding as UTF-8; a malformed escape throws. */",
    "    private fun decode(s: String): String {",
    "        if ('%' !in s) return s",
    "        val bytes = ArrayList<Byte>()",
    "        var i = 0",
    "        while (i < s.length) {",
    "            val c = s[i]",
    "            if (c == '%') {",
    '                if (i + 3 > s.length) throw IllegalArgumentException("bad escape")',
    "                val hex = s.substring(i + 1, i + 3)",
    "                if (!hex.all { it in '0'..'9' || it in 'a'..'f' || it in 'A'..'F' }) throw IllegalArgumentException(\"bad escape\")",
    "                val v = hex.toInt(16)",
    "                bytes.add(v.toByte())",
    "                i += 3",
    "            } else {",
    "                bytes.addAll(c.toString().encodeToByteArray().toList())",
    "                i++",
    "            }",
    "        }",
    "        return bytes.toByteArray().decodeToString(throwOnInvalidSequence = true)",
    "    }",
    "",
    "    /** The route a link opens and its params, or null. Most written-out segments wins; ties go to the first screen. */",
    "    fun match(url: String): Pair<String, Map<String, String>>? {",
    "        val text = url.trim()",
    '        val sep = text.indexOf("://")',
    "        if (sep < 0) return null",
    "        if (!text.substring(0, sep).equals(SCHEME, ignoreCase = true)) return null",
    "        val rest = text.substring(sep + 3).substringBefore('#').substringBefore('?')",
    "        val host = rest.substringBefore('/')",
    "        if (HOSTS.isNotEmpty() && host.lowercase() !in HOSTS) return null",
    "        val parts = try { segments(rest.substring(host.length)).map { decode(it) } } catch (e: Exception) { return null }",
    "        var best: Pair<String, Map<String, String>>? = null",
    "        var bestLiterals = -1",
    "        for (route in ROUTES) {",
    "            val want = segments(route)",
    "            if (want.size != parts.size) continue",
    "            val args = HashMap<String, String>()",
    "            var literals = 0",
    "            var ok = true",
    "            for (i in want.indices) {",
    "                val w = want[i]",
    "                if (w.startsWith(':')) {",
    "                    if (parts[i].isEmpty()) ok = false else args[w.substring(1)] = parts[i]",
    "                } else if (w == parts[i]) literals++ else ok = false",
    "                if (!ok) break",
    "            }",
    "            if (ok && literals > bestLiterals) { best = route to args; bestLiterals = literals }",
    "        }",
    "        return best",
    "    }",
    "}",
    "",
  ].join("\n");
}

/** `Navigator.handleLink`: opens the screen a link names with the same landing rules as the simulator. */
function linkHandler(doc: Project, start: Screen, guarded: boolean): string[] {
  if (!doc.navigation.links) return [];
  const nav = doc.navigation;
  const dest = (id: string) => doc.screens.find((s) => s.id === id)?.route;
  const tabRoutes =
    nav.type === "stack"
      ? []
      : nav.tabs.flatMap((t) => {
          const r = dest(t.screenId);
          return r === undefined ? [] : [kotlinString(r)];
        });
  const resolve = (v: string) => (guarded ? `resolveGuards(${v})` : v);
  return [
    "    /** Opens the screen a deep link names. A guard redirect drops the link's params; unknown links are ignored. */",
    "    fun handleLink(url: String) {",
    '        val m = Links.match(url) ?: run { println("link ignored: $url"); return }',
    `        val to = ${resolve("m.first")}`,
    "        val args = if (to == m.first) m.second else emptyMap()",
    `        if (to == ${kotlinString(start.route)} || to in setOf<String>(${tabRoutes.join(", ")})) {`,
    "            stack.clear(); stack.add(Entry(to, args)); return",
    "        }",
    `        val home = ${resolve(kotlinString(start.route))}`,
    "        stack.clear()",
    "        if (home != to) stack.add(Entry(home))",
    "        stack.add(Entry(to, args))",
    "    }",
  ];
}

/** Same rule for the side menu: drawer navigation with at least two destinations. */
const drawered = (doc: Project): boolean =>
  doc.navigation.type === "drawer" && doc.navigation.tabs.length >= 2;

/** The side menu shown while a destination screen is on top; other screens (pushed details) fill the window. */
function drawerSource(): string[] {
  return [
    "@Composable",
    "private fun DrawerScaffold(navigator: Navigator, content: @Composable () -> Unit) {",
    "    val onDestination = tabs.any { it.route == navigator.route }",
    "    if (!onDestination) { content(); return }",
    "    val drawerState = rememberDrawerState(DrawerValue.Closed)",
    "    val scope = rememberCoroutineScope()",
    "    ModalNavigationDrawer(",
    "        drawerState = drawerState,",
    "        drawerContent = {",
    "            ModalDrawerSheet {",
    "                Spacer(Modifier.height(12.dp))",
    "                tabs.forEach { tab ->",
    "                    NavigationDrawerItem(",
    "                        label = { Text(tab.label) },",
    "                        selected = tab.route == navigator.route,",
    "                        onClick = {",
    "                            scope.launch { drawerState.close() }",
    "                            navigator.selectTab(tab.route)",
    "                        },",
    "                        modifier = Modifier.padding(NavigationDrawerItemDefaults.ItemPadding),",
    "                    )",
    "                }",
    "            }",
    "        },",
    "    ) {",
    "        Box(Modifier.fillMaxSize()) {",
    "            content()",
    '            TextButton(onClick = { scope.launch { drawerState.open() } }, modifier = Modifier.align(Alignment.TopEnd).windowInsetsPadding(WindowInsets.statusBars)) { Text("Menu") }',
    "        }",
    "    }",
    "}",
    "",
  ];
}

/** The bottom bar shown while a tab screen is on top; other screens (pushed details) fill the window. */
function tabsSource(doc: Project, _names: Map<string, string>): string[] {
  if (drawered(doc)) return [...tabListSource(doc), ...drawerSource()];
  if (!tabbed(doc)) return [];
  return [...tabListSource(doc), ...tabBarSource()];
}

function tabListSource(doc: Project): string[] {
  const routeOf = new Map(doc.screens.map((s) => [s.id, s.route]));
  const tabs = doc.navigation.tabs.filter((t) => routeOf.has(t.screenId));
  const screenOf = new Map(doc.screens.map((s) => [s.id, s]));
  return [
    "private data class Tab(val route: String, val label: String, val icon: String)",
    "",
    "private val tabs = listOf(",
    ...tabs.map((t) => {
      const label = t.label || screenOf.get(t.screenId)?.name || "";
      return `    Tab(${kotlinString(routeOf.get(t.screenId) ?? "/")}, ${kotlinString(label)}, ${kotlinString(t.icon ?? "")}),`;
    }),
    ")",
    "",
  ];
}

function tabBarSource(): string[] {
  return [
    "/** Set by the iOS app to draw the tab bar natively (Liquid Glass); null on Android, which uses Material. */",
    "var nativeTabBar: (@Composable (",
    "    titles: List<String>, icons: List<String>, selected: Int, tintHex: String, onSelect: (Int) -> Unit, modifier: Modifier,",
    ") -> Unit)? = null",
    "",
    "private val NativeTabBarHeight = 84.dp",
    "",
    "@Composable",
    "private fun TabScaffold(navigator: Navigator, content: @Composable () -> Unit) {",
    "    val onTab = tabs.any { it.route == navigator.route }",
    "    if (!onTab) { content(); return }",
    "    val native = nativeTabBar",
    "    if (native != null) {",
    "        val tint = \"#\" + (MaterialTheme.colorScheme.primary.toArgb() and 0xFFFFFF).toString(16).padStart(6, '0')",
    "        Box(Modifier.fillMaxSize()) {",
    "            Box(Modifier.fillMaxSize().padding(bottom = NativeTabBarHeight)) { content() }",
    "            native(",
    "                tabs.map { it.label }, tabs.map { it.icon }, tabs.indexOfFirst { it.route == navigator.route }, tint,",
    "                { navigator.selectTab(tabs[it].route) }, Modifier.align(Alignment.BottomCenter).navigationBarsPadding(),",
    "            )",
    "        }",
    "        return",
    "    }",
    "    Scaffold(",
    "        contentWindowInsets = WindowInsets(0),",
    "        bottomBar = {",
    "            NavigationBar {",
    "                tabs.forEach { tab ->",
    "                    NavigationBarItem(",
    "                        selected = tab.route == navigator.route,",
    "                        onClick = { navigator.selectTab(tab.route) },",
    '                        icon = { Text("•") },',
    "                        label = { Text(tab.label) },",
    "                    )",
    "                }",
    "            }",
    "        },",
    "    ) { inner -> Box(Modifier.padding(inner)) { content() } }",
    "}",
    "",
  ];
}

/** iOS-only glue: lets the Swift app draw the tab bar (Liquid Glass) through a native controller. */
function glassTabBarKotlin(pkg: string): string {
  return [
    `package ${pkg}`,
    "",
    "import androidx.compose.foundation.layout.fillMaxWidth",
    "import androidx.compose.foundation.layout.height",
    "import androidx.compose.runtime.remember",
    "import androidx.compose.ui.unit.dp",
    "import androidx.compose.ui.viewinterop.UIKitInteropProperties",
    "import androidx.compose.ui.viewinterop.UIKitViewController",
    "import platform.UIKit.UIViewController",
    "",
    "/** One native tab bar. The Swift app implements it with a SwiftUI view. */",
    "interface GlassTabBarView {",
    "    val controller: UIViewController",
    "    fun update(titles: List<String>, icons: List<String>, selected: Int, tintHex: String, onSelect: (Int) -> Unit)",
    "}",
    "",
    "interface GlassTabBarHost {",
    "    fun create(): GlassTabBarView",
    "}",
    "",
    "/** Replaces the Material tab bar with the host's native one. Does nothing when the host gave none. */",
    "fun installGlassTabBar(host: GlassTabBarHost?) {",
    "    if (host == null) return",
    "    nativeTabBar = { titles, icons, selected, tintHex, onSelect, modifier ->",
    "        val view = remember { host.create() }",
    "        UIKitViewController(",
    "            factory = { view.controller },",
    "            modifier = modifier.fillMaxWidth().height(84.dp),",
    "            update = { view.update(titles, icons, selected, tintHex, onSelect) },",
    "            properties = UIKitInteropProperties(isInteractive = true, isNativeAccessibilityEnabled = true),",
    "        )",
    "    }",
    "}",
    "",
  ].join("\n");
}

const GLASS_TAB_BAR_SWIFT = `import SwiftUI
import Shared

/// Tab state the shared Compose code pushes in; SwiftUI redraws when it changes.
final class TabBarModel: ObservableObject {
    @Published var titles: [String] = []
    @Published var icons: [String] = []
    @Published var selected = 0
    @Published var tint = Color.accentColor
    var onSelect: (Int) -> Void = { _ in }
}

/// Maps the project's icon names to SF Symbols. Unknown names get a plain circle.
private func symbol(for icon: String, selected: Bool) -> String {
    let base: String
    switch icon.lowercased() {
    case "home": base = "house"
    case "chart", "stats", "activity": base = "chart.bar"
    case "person", "user", "profile": base = "person"
    case "settings", "gear": base = "gearshape"
    case "search": base = "magnifyingglass"
    case "heart", "favorite": base = "heart"
    case "star": base = "star"
    case "bell", "notifications": base = "bell"
    case "list": base = "list.bullet"
    case "camera": base = "camera"
    case "map", "location": base = "map"
    case "message", "chat": base = "message"
    case "cart": base = "cart"
    default: base = "circle"
    }
    return selected ? "\\(base).fill" : base
}

/// Liquid Glass on iOS 26 and later; a frosted material capsule before that.
private struct GlassCapsule: ViewModifier {
    @ViewBuilder
    func body(content: Content) -> some View {
        if #available(iOS 26.0, *) {
            content.glassEffect(.regular.interactive(), in: Capsule())
        } else {
            content
                .background(.ultraThinMaterial, in: Capsule())
                .overlay(Capsule().strokeBorder(Color.white.opacity(0.28), lineWidth: 0.5))
                .shadow(color: .black.opacity(0.12), radius: 12, y: 4)
        }
    }
}

struct GlassTabBar: View {
    @ObservedObject var model: TabBarModel

    var body: some View {
        HStack(spacing: 2) {
            ForEach(Array(model.titles.enumerated()), id: \\.offset) { i, title in
                let on = i == model.selected
                Button {
                    model.onSelect(i)
                } label: {
                    VStack(spacing: 2) {
                        Image(systemName: symbol(for: i < model.icons.count ? model.icons[i] : "", selected: on))
                            .font(.system(size: 20, weight: .medium))
                            .frame(height: 24)
                        Text(title).font(.caption2.weight(on ? .semibold : .regular))
                    }
                    .frame(maxWidth: .infinity)
                    .padding(.vertical, 8)
                    .foregroundStyle(on ? model.tint : Color.secondary)
                    .background {
                        if on { Capsule().fill(model.tint.opacity(0.16)) }
                    }
                    .contentShape(Capsule())
                }
                .buttonStyle(.plain)
                .accessibilityLabel(title)
                .accessibilityAddTraits(on ? [.isButton, .isSelected] : .isButton)
            }
        }
        .padding(6)
        .modifier(GlassCapsule())
        .padding(.horizontal, 20)
        .padding(.bottom, 6)
        .frame(maxHeight: .infinity, alignment: .bottom)
    }
}

private func color(fromHex hex: String) -> Color? {
    var s = hex.trimmingCharacters(in: .whitespaces)
    if s.hasPrefix("#") { s.removeFirst() }
    guard s.count == 6, let v = UInt32(s, radix: 16) else { return nil }
    return Color(red: Double((v >> 16) & 255) / 255, green: Double((v >> 8) & 255) / 255, blue: Double(v & 255) / 255)
}

final class GlassTabBarImpl: NSObject, GlassTabBarView {
    private let model = TabBarModel()
    let controller: UIViewController

    override init() {
        let host = UIHostingController(rootView: GlassTabBar(model: model))
        // Transparent, so the app shows through and under the glass.
        host.view.backgroundColor = .clear
        controller = host
        super.init()
    }

    func update(titles: [String], icons: [String], selected: Int32, tintHex: String, onSelect: @escaping (KotlinInt) -> Void) {
        model.titles = titles
        model.icons = icons
        model.selected = Int(selected)
        model.tint = color(fromHex: tintHex) ?? .accentColor
        model.onSelect = { onSelect(KotlinInt(int: Int32($0))) }
    }
}

final class GlassTabBarHostImpl: NSObject, GlassTabBarHost {
    func create() -> GlassTabBarView { GlassTabBarImpl() }
}
`;

export const composeTarget: CodegenTarget = {
  id: "compose",
  emit(doc: Project): VFS {
    // The scheme and hosts are written into the manifest and plist, so never trust them unchecked.
    const links = doc.navigation.links;
    const linkProblem = links
      ? (schemeProblem(links.scheme) ?? links.hosts.map(hostProblem).find((p) => p !== null))
      : null;
    if (linkProblem) throw new Error(`Invalid deep link settings: ${linkProblem}`);
    const out: VFS = new Map();
    const pkg = doc.appId;
    const base = `shared/src/commonMain/kotlin/${pkg.replace(/\./g, "/")}`;
    const used = new Set<string>();
    const names = new Map<string, string>(
      doc.screens.map((s) => [s.id, uniqueName(pascal(s.name), used)]),
    );
    const routeOf = new Map(doc.screens.map((s) => [s.id, s.route]));
    out.set(
      `${base}/Permissions.kt`,
      [
        `package ${pkg}`,
        "",
        "/** Runtime-permission entry point for `Ask for permission` actions; each platform host installs its handler. */",
        "object Permissions {",
        "    var handler: (String) -> Unit = {}",
        "    fun request(capability: String) = handler(capability)",
        "}",
      ].join("\n"),
    );
    if (doc.collections.length) out.set(`${base}/MockData.kt`, mockData(doc, pkg));
    if (doc.dataSources.length) {
      out.set(`${base}/Data.kt`, dataSourcesSource(doc, pkg));
      out.set(`${base}/BuildSecrets.kt`, buildSecretsSource(doc, pkg));
    }
    out.set(
      `${base}/AppState.kt`,
      [
        `package ${pkg}`,
        "",
        "import androidx.compose.runtime.getValue",
        "import androidx.compose.runtime.mutableStateOf",
        "import androidx.compose.runtime.setValue",
        "import kotlin.math.abs",
        "",
        "/** Formats a number the way the editor does: 3, not 3.0. */",
        "internal fun fmt(d: Double): String = if (d.isFinite() && d % 1.0 == 0.0 && abs(d) < 1e15) d.toLong().toString() else d.toString()",
        "",
        "/** App-wide state declared in the editor. */",
        "object AppState {",
        ...doc.state.map((v) => {
          const init =
            v.type === "string"
              ? kotlinString(typeof v.initial === "string" ? v.initial : "")
              : v.type === "number"
                ? kotlinDouble(typeof v.initial === "number" ? v.initial : 0)
                : String(v.initial === true);
          return `    var ${v.name} by mutableStateOf(${init})`;
        }),
        "}",
      ].join("\n"),
    );
    for (const s of doc.screens)
      screenFiles(
        doc,
        s,
        names.get(s.id)!,
        {
          doc: {
            ...doc,
            state: [
              ...doc.state,
              ...routeVars(s.route),
              ...doc.dataSources.flatMap((d) =>
                dataVars(d.name, { loading: false, error: false, count: 0 }),
              ),
            ],
          },
          routeOf,
          vmFields: [],
          used: new Set(),
        },
        out,
        base,
      );
    const start = doc.screens.find((s) => s.id === doc.navigation.startScreen) ?? doc.screens[0]!;
    const guarded = guardBranches(doc).length > 0;

    if (doc.navigation.links) out.set(`${base}/Links.kt`, linksSource(doc, pkg));
    out.set(
      `${base}/Navigation.kt`,
      [
        `package ${pkg}`,
        "",
        "import androidx.compose.runtime.*",
        ...(hasModal(doc)
          ? [
              "import androidx.compose.runtime.snapshots.SnapshotStateList",
              "import androidx.compose.material3.ExperimentalMaterial3Api",
              "import androidx.compose.material3.ModalBottomSheet",
            ]
          : []),
        ...(drawered(doc)
          ? [
              "import androidx.compose.foundation.layout.Box",
              "import androidx.compose.foundation.layout.Spacer",
              "import androidx.compose.foundation.layout.WindowInsets",
              "import androidx.compose.foundation.layout.fillMaxSize",
              "import androidx.compose.foundation.layout.height",
              "import androidx.compose.foundation.layout.padding",
              "import androidx.compose.foundation.layout.statusBars",
              "import androidx.compose.foundation.layout.windowInsetsPadding",
              "import androidx.compose.material3.DrawerValue",
              "import androidx.compose.material3.ModalDrawerSheet",
              "import androidx.compose.material3.ModalNavigationDrawer",
              "import androidx.compose.material3.NavigationDrawerItem",
              "import androidx.compose.material3.NavigationDrawerItemDefaults",
              "import androidx.compose.material3.Text",
              "import androidx.compose.material3.TextButton",
              "import androidx.compose.material3.rememberDrawerState",
              "import androidx.compose.ui.Alignment",
              "import androidx.compose.ui.Modifier",
              "import androidx.compose.ui.unit.dp",
              "import kotlinx.coroutines.launch",
            ]
          : []),
        ...(tabbed(doc)
          ? [
              "import androidx.compose.foundation.layout.Box",
              "import androidx.compose.foundation.layout.WindowInsets",
              "import androidx.compose.foundation.layout.padding",
              "import androidx.compose.material3.NavigationBar",
              "import androidx.compose.material3.NavigationBarItem",
              "import androidx.compose.material3.Scaffold",
              "import androidx.compose.material3.MaterialTheme",
              "import androidx.compose.material3.Text",
              "import androidx.compose.foundation.layout.fillMaxSize",
              "import androidx.compose.foundation.layout.navigationBarsPadding",
              "import androidx.compose.ui.Alignment",
              "import androidx.compose.ui.Modifier",
              "import androidx.compose.ui.graphics.toArgb",
              "import androidx.compose.ui.unit.dp",
            ]
          : []),
        ...doc.screens.map((s) => `import ${pkg}.screens.${names.get(s.id)}Screen`),
        "",
        ...guardSource(doc),
        ...(hasModal(doc)
          ? [
              "class Navigator private constructor(val stack: SnapshotStateList<Entry>, private val pinned: Entry?) {",
              "    class Entry(val route: String, val args: Map<String, String> = emptyMap())",
              `    constructor(start: String) : this(mutableStateListOf(Entry(${guarded ? "resolveGuards(start)" : "start"})), null)`,
              "    val route: String get() = stack.last().route",
              '    fun arg(name: String): String = (pinned ?: stack.last()).args[name] ?: ""',
              guarded
                ? "    fun navigate(route: String, args: Map<String, String> = emptyMap()) { val to = resolveGuards(route); stack.add(if (to == route) Entry(route, args) else Entry(to)) }"
                : "    fun navigate(route: String, args: Map<String, String> = emptyMap()) { stack.add(Entry(route, args)) }",
              "    fun back() { if (stack.size > 1) stack.removeAt(stack.lastIndex) }",
              "    /** Switches tab: tabs are roots, so the back stack restarts there. */",
              guarded
                ? "    fun selectTab(route: String) { stack.clear(); stack.add(Entry(resolveGuards(route))) }"
                : "    fun selectTab(route: String) { stack.clear(); stack.add(Entry(route)) }",
              "    /** The same stack, with params read from [entry]: for a screen drawn beneath a modal sheet. */",
              "    fun at(entry: Entry): Navigator = Navigator(stack, entry)",
              ...linkHandler(doc, start, guarded),
              "}",
              "",
            ]
          : [
              "class Navigator(start: String) {",
              "    class Entry(val route: String, val args: Map<String, String> = emptyMap())",
              `    val stack = mutableStateListOf(Entry(${guarded ? "resolveGuards(start)" : "start"}))`,
              "    val route: String get() = stack.last().route",
              '    fun arg(name: String): String = stack.last().args[name] ?: ""',
              guarded
                ? "    fun navigate(route: String, args: Map<String, String> = emptyMap()) { val to = resolveGuards(route); stack.add(if (to == route) Entry(route, args) else Entry(to)) }"
                : "    fun navigate(route: String, args: Map<String, String> = emptyMap()) { stack.add(Entry(route, args)) }",
              "    fun back() { if (stack.size > 1) stack.removeAt(stack.lastIndex) }",
              "    /** Switches tab: tabs are roots, so the back stack restarts there. */",
              guarded
                ? "    fun selectTab(route: String) { stack.clear(); stack.add(Entry(resolveGuards(route))) }"
                : "    fun selectTab(route: String) { stack.clear(); stack.add(Entry(route)) }",
              ...linkHandler(doc, start, guarded),
              "}",
              "",
            ]),
        ...tabsSource(doc, names),
        ...(hasModal(doc)
          ? modalHostSource(doc, names, tabbed(doc), drawered(doc))
          : [
              "@Composable",
              "fun AppNavHost(navigator: Navigator) {",
              ...(tabbed(doc)
                ? ["    TabScaffold(navigator) { ScreenHost(navigator) }"]
                : drawered(doc)
                  ? ["    DrawerScaffold(navigator) { ScreenHost(navigator) }"]
                  : ["    ScreenHost(navigator)"]),
              "}",
              "",
              "@Composable",
              "private fun ScreenHost(navigator: Navigator) {",
              "    when (navigator.route) {",
              ...doc.screens.map(
                (s) => `        ${kotlinString(s.route)} -> ${names.get(s.id)}Screen(navigator)`,
              ),
              "        else -> {}",
              "    }",
              "}",
            ]),
      ].join("\n"),
    );
    const light = resolveTheme(doc.theme.tokens, "light");
    const dark = resolveTheme(doc.theme.tokens, "dark");
    const scheme = (fn: string, t: typeof light) =>
      [
        `private val ${fn === "lightColorScheme" ? "LightColors" : "DarkColors"} = ${fn}(`,
        `    primary = ${argb(t.colors.primary)},`,
        `    onPrimary = ${argb(t.colors.onPrimary)},`,
        `    background = ${argb(t.colors.background)},`,
        `    onBackground = ${argb(t.colors.onBackground)},`,
        `    surface = ${argb(t.colors.surface)},`,
        `    onSurface = ${argb(t.colors.onSurface)},`,
        `    outline = ${argb(t.colors.outline)},`,
        `    error = ${argb(t.colors.error)},`,
        ")",
      ].join("\n");
    const family = { serif: "FontFamily.Serif", mono: "FontFamily.Monospace" }[
      light.fontFamily as "serif" | "mono"
    ];
    const STYLES = [
      "displayLarge",
      "displayMedium",
      "displaySmall",
      "headlineLarge",
      "headlineMedium",
      "headlineSmall",
      "titleLarge",
      "titleMedium",
      "titleSmall",
      "bodyLarge",
      "bodyMedium",
      "bodySmall",
      "labelLarge",
      "labelMedium",
      "labelSmall",
    ];
    out.set(
      `${base}/Theme.kt`,
      [
        `package ${pkg}`,
        "",
        "import androidx.compose.foundation.isSystemInDarkTheme",
        "import androidx.compose.foundation.shape.RoundedCornerShape",
        "import androidx.compose.material3.*",
        "import androidx.compose.runtime.Composable",
        "import androidx.compose.ui.graphics.Color",
        ...(family ? ["import androidx.compose.ui.text.font.FontFamily"] : []),
        "import androidx.compose.ui.unit.dp",
        "",
        scheme("lightColorScheme", light),
        "",
        scheme("darkColorScheme", dark),
        "",
        "private val AppShapes = Shapes(",
        `    small = RoundedCornerShape(${Math.round(light.radius / 2)}.dp),`,
        `    medium = RoundedCornerShape(${light.radius}.dp),`,
        `    large = RoundedCornerShape(${Math.round((light.radius * 4) / 3)}.dp),`,
        ")",
        "",
        ...(family
          ? [
              "private val AppTypography = Typography().let { t ->",
              "    t.copy(",
              ...STYLES.map((st) => `        ${st} = t.${st}.copy(fontFamily = ${family}),`),
              "    )",
              "}",
              "",
            ]
          : []),
        "@Composable",
        "fun AppTheme(content: @Composable () -> Unit) {",
        "    MaterialTheme(",
        "        colorScheme = if (isSystemInDarkTheme()) DarkColors else LightColors,",
        "        shapes = AppShapes,",
        ...(family ? ["        typography = AppTypography,"] : []),
        "        content = content,",
        "    )",
        "}",
      ].join("\n"),
    );
    out.set(
      `${base}/App.kt`,
      [
        `package ${pkg}`,
        "",
        "import androidx.compose.material3.MaterialTheme",
        "import androidx.compose.material3.Surface",
        "import androidx.compose.runtime.*",
        "",
        "@Composable",
        "fun App() {",
        "    AppTheme {",
        "        Surface(color = MaterialTheme.colorScheme.background) {",
        `            val navigator = remember { Navigator(${kotlinString(start.route)}) }`,
        ...(doc.navigation.links
          ? [
              "            LaunchedEffect(Links.pending) {",
              "                val u = Links.pending",
              "                if (u != null) { navigator.handleLink(u); Links.pending = null }",
              "            }",
            ]
          : []),
        "            AppNavHost(navigator)",
        "        }",
        "    }",
        "}",
      ].join("\n"),
    );
    out.set(
      "shared/src/iosMain/kotlin/MainViewController.kt",
      withIosLink(
        doc,
        pkg,
        tabbed(doc)
          ? `import androidx.compose.ui.window.ComposeUIViewController\nimport ${pkg}.App\nimport ${pkg}.GlassTabBarHost\nimport ${pkg}.installGlassTabBar\nimport ${pkg}.installIosPermissions\n\nfun MainViewController(glassTabBars: GlassTabBarHost? = null) = ComposeUIViewController {\n    installIosPermissions()\n    installGlassTabBar(glassTabBars)\n    App()\n}\n`
          : `import androidx.compose.ui.window.ComposeUIViewController\nimport ${pkg}.App\nimport ${pkg}.installIosPermissions\n\nfun MainViewController() = ComposeUIViewController { installIosPermissions(); App() }\n`,
      ),
    );
    if (tabbed(doc))
      out.set(
        `shared/src/iosMain/kotlin/${pkg.replace(/\./g, "/")}/GlassTabBar.kt`,
        glassTabBarKotlin(pkg),
      );
    iosFiles(doc, pkg, out);

    const perms = doc.capabilities.filter((c) => c.enabled);
    const manifestPerms = perms.flatMap((c) => capabilityInfo(c.id).android);
    const manifestPermList = [
      ...new Set([
        ...manifestPerms,
        ...(doc.dataSources.length ? ["android.permission.INTERNET"] : []),
      ]),
    ];
    const hasTextField = doc.screens.some((sc) => containsType(sc.root, "TextField"));
    out.set(
      "androidApp/src/main/AndroidManifest.xml",
      [
        '<?xml version="1.0" encoding="utf-8"?>',
        '<manifest xmlns:android="http://schemas.android.com/apk/res/android">',
        ...manifestPermList.map((p) => `    <uses-permission android:name="${p}" />`),
        `    <application android:label=${JSON.stringify(doc.name.replace(/[<>&"]/g, ""))} android:theme="@android:style/Theme.Material.Light.NoActionBar" android:allowBackup="false">`,
        `        <activity android:name=".MainActivity" android:exported="true"${doc.navigation.links ? ' android:launchMode="singleTask"' : ""}${hasTextField ? ' android:windowSoftInputMode="adjustResize"' : ""}>`,
        "            <intent-filter>",
        '                <action android:name="android.intent.action.MAIN" />',
        '                <category android:name="android.intent.category.LAUNCHER" />',
        "            </intent-filter>",
        ...(doc.navigation.links
          ? [
              "            <intent-filter>",
              '                <action android:name="android.intent.action.VIEW" />',
              '                <category android:name="android.intent.category.DEFAULT" />',
              '                <category android:name="android.intent.category.BROWSABLE" />',
              ...(doc.navigation.links.hosts.length
                ? doc.navigation.links.hosts.map(
                    (h) =>
                      `                <data android:scheme="${doc.navigation.links!.scheme}" android:host="${h}" />`,
                  )
                : [`                <data android:scheme="${doc.navigation.links.scheme}" />`]),
              "            </intent-filter>",
            ]
          : []),
        "        </activity>",
        "    </application>",
        "</manifest>",
      ].join("\n"),
    );
    out.set(
      `androidApp/src/main/kotlin/${pkg.replace(/\./g, "/")}/MainActivity.kt`,
      [
        `package ${pkg}`,
        "",
        "import android.Manifest",
        "import android.app.AlertDialog",
        "import android.content.Intent",
        "import android.content.pm.PackageManager",
        "import android.net.Uri",
        "import android.os.Build",
        "import android.os.Bundle",
        "import android.provider.Settings",
        "import androidx.activity.ComponentActivity",
        "import androidx.activity.compose.setContent",
        "import androidx.activity.enableEdgeToEdge",
        "import androidx.activity.result.contract.ActivityResultContracts",
        "import androidx.core.content.ContextCompat",
        "",
        "class MainActivity : ComponentActivity() {",
        "    private val launcher = registerForActivityResult(ActivityResultContracts.RequestMultiplePermissions()) { results ->",
        '        // Denied with no rationale left means "don\'t ask again": settings is the only way to recover.',
        "        if (results.any { (permission, granted) -> !granted && !shouldShowRequestPermissionRationale(permission) }) openAppSettings()",
        "    }",
        "",
        "    private val reasons = mapOf(",
        ...perms.map(
          (c) =>
            `        ${kotlinString(c.id)} to ${kotlinString(c.reason?.trim() || `This feature needs access to ${c.id}.`)},`,
        ),
        "    )",
        "",
        "    override fun onCreate(savedInstanceState: Bundle?) {",
        "        super.onCreate(savedInstanceState)",
        "        enableEdgeToEdge()",
        "        Permissions.handler = ::requestCapability",
        ...(doc.navigation.links ? ["        Links.pending = intent?.dataString"] : []),
        "        setContent { App() }",
        "    }",
        ...(doc.navigation.links
          ? [
              "",
              "    override fun onNewIntent(intent: Intent) {",
              "        super.onNewIntent(intent)",
              "        setIntent(intent)",
              "        Links.pending = intent.dataString",
              "    }",
            ]
          : []),
        "",
        "    private fun permissionsFor(capability: String): Array<String> = when (capability) {",
        '        "camera" -> arrayOf(Manifest.permission.CAMERA)',
        '        "location" -> arrayOf(Manifest.permission.ACCESS_COARSE_LOCATION, Manifest.permission.ACCESS_FINE_LOCATION)',
        '        "notifications", "push" ->',
        "            if (Build.VERSION.SDK_INT >= 33) arrayOf(Manifest.permission.POST_NOTIFICATIONS) else emptyArray()",
        "        else -> emptyArray()",
        "    }",
        "",
        "    /** Check at call time (never cache a grant), explain when Android asks us to, then request. */",
        "    private fun requestCapability(capability: String) {",
        "        val missing = permissionsFor(capability)",
        "            .filter { ContextCompat.checkSelfPermission(this, it) != PackageManager.PERMISSION_GRANTED }",
        "            .toTypedArray()",
        "        if (missing.isEmpty()) return",
        "        if (missing.any { shouldShowRequestPermissionRationale(it) }) {",
        "            AlertDialog.Builder(this)",
        '                .setTitle("Permission needed")',
        '                .setMessage(reasons[capability] ?: "This feature needs your permission.")',
        '                .setPositiveButton("Continue") { _, _ -> launcher.launch(missing) }',
        '                .setNegativeButton("Not now", null)',
        "                .show()",
        "        } else {",
        "            launcher.launch(missing)",
        "        }",
        "    }",
        "",
        "    private fun openAppSettings() {",
        '        startActivity(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.fromParts("package", packageName, null)))',
        "    }",
        "}",
      ].join("\n"),
    );

    out.set(
      "settings.gradle.kts",
      [
        `rootProject.name = ${kotlinString(pascal(doc.name))}`,
        "",
        "pluginManagement { repositories { google(); mavenCentral(); gradlePluginPortal() } }",
        "dependencyResolutionManagement { repositories { google(); mavenCentral() } }",
        'include(":shared", ":androidApp")',
      ].join("\n"),
    );
    out.set(
      "build.gradle.kts",
      [
        "plugins {",
        "    alias(libs.plugins.androidApplication) apply false",
        "    alias(libs.plugins.androidKotlinMultiplatformLibrary) apply false",
        "    alias(libs.plugins.kotlinMultiplatform) apply false",
        "    alias(libs.plugins.composeMultiplatform) apply false",
        "    alias(libs.plugins.composeCompiler) apply false",
        "}",
      ].join("\n"),
    );
    out.set(
      "gradle.properties",
      "org.gradle.jvmargs=-Xmx3g -Dfile.encoding=UTF-8\nandroid.useAndroidX=true\nkotlin.code.style=official\norg.gradle.configuration-cache=false\n",
    );
    out.set(
      "gradle/libs.versions.toml",
      [
        "[versions]",
        `agp = "${VERSIONS.agp}"`,
        `kotlin = "${VERSIONS.kotlin}"`,
        `compose = "${VERSIONS.compose}"`,
        `activity = "${VERSIONS.activity}"`,
        ...(doc.dataSources.length
          ? [
              `ktor = "${VERSIONS.ktor}"`,
              `serialization = "${VERSIONS.serialization}"`,
              `coroutines = "${VERSIONS.coroutines}"`,
            ]
          : []),
        "",
        "[libraries]",
        'androidx-activity-compose = { module = "androidx.activity:activity-compose", version.ref = "activity" }',
        ...(doc.dataSources.length
          ? [
              'ktor-client-core = { module = "io.ktor:ktor-client-core", version.ref = "ktor" }',
              'ktor-client-okhttp = { module = "io.ktor:ktor-client-okhttp", version.ref = "ktor" }',
              'ktor-client-darwin = { module = "io.ktor:ktor-client-darwin", version.ref = "ktor" }',
              'serialization-json = { module = "org.jetbrains.kotlinx:kotlinx-serialization-json", version.ref = "serialization" }',
              'coroutines-core = { module = "org.jetbrains.kotlinx:kotlinx-coroutines-core", version.ref = "coroutines" }',
            ]
          : []),
        "",
        "[plugins]",
        'androidApplication = { id = "com.android.application", version.ref = "agp" }',
        'androidKotlinMultiplatformLibrary = { id = "com.android.kotlin.multiplatform.library", version.ref = "agp" }',
        'kotlinMultiplatform = { id = "org.jetbrains.kotlin.multiplatform", version.ref = "kotlin" }',
        'composeMultiplatform = { id = "org.jetbrains.compose", version.ref = "compose" }',
        'composeCompiler = { id = "org.jetbrains.kotlin.plugin.compose", version.ref = "kotlin" }',
      ].join("\n"),
    );
    out.set(
      "shared/build.gradle.kts",
      [
        "plugins {",
        "    alias(libs.plugins.kotlinMultiplatform)",
        "    alias(libs.plugins.androidKotlinMultiplatformLibrary)",
        "    alias(libs.plugins.composeMultiplatform)",
        "    alias(libs.plugins.composeCompiler)",
        "}",
        "",
        "kotlin {",
        `    androidLibrary { namespace = "${pkg}.shared"; compileSdk = 37; minSdk = 26 }`,
        '    listOf(iosArm64(), iosSimulatorArm64()).forEach { it.binaries.framework { baseName = "Shared"; isStatic = true } }',
        "    sourceSets {",
        "        commonMain.dependencies {",
        "            implementation(compose.runtime)",
        "            implementation(compose.foundation)",
        "            implementation(compose.material3)",
        "            implementation(compose.ui)",
        ...(doc.dataSources.length
          ? [
              "            implementation(libs.ktor.client.core)",
              "            implementation(libs.serialization.json)",
              "            implementation(libs.coroutines.core)",
            ]
          : []),
        "        }",
        ...(doc.dataSources.length
          ? [
              "        androidMain.dependencies { implementation(libs.ktor.client.okhttp) }",
              "        iosMain.dependencies { implementation(libs.ktor.client.darwin) }",
            ]
          : []),
        "    }",
        "}",
      ].join("\n"),
    );
    out.set(
      "androidApp/build.gradle.kts",
      [
        "plugins {",
        "    alias(libs.plugins.androidApplication)",
        "    alias(libs.plugins.composeMultiplatform)",
        "    alias(libs.plugins.composeCompiler)",
        "}",
        "",
        `android {`,
        `    namespace = "${pkg}"`,
        "    compileSdk = 37",
        `    defaultConfig { applicationId = "${pkg}"; minSdk = 26; targetSdk = 36; versionCode = 1; versionName = "1.0" }`,
        "}",
        "",
        "dependencies {",
        '    implementation(project(":shared"))',
        "    implementation(libs.androidx.activity.compose)",
        "}",
      ].join("\n"),
    );
    out.set(".gitignore", ".gradle\nbuild\nlocal.properties\n.idea\n*.keystore\n.env\n");
    out.set(
      "README.md",
      `# ${doc.name}\n\nGenerated by Pocketloom. No Pocketloom runtime dependency.\n\nNeeds JDK 17+ and Gradle 9+ (once, to create the wrapper). Android Studio sets up the Android SDK path; on the command line set ANDROID_HOME.\n\n\`\`\`\ngradle wrapper\n./gradlew :androidApp:assembleDebug\n\`\`\`\n\n## iOS (on a Mac)\n\n\`\`\`\nbrew install xcodegen\ncd iosApp && xcodegen generate && open iosApp.xcodeproj\n\`\`\`\n\nPush notifications on a device also need an Apple developer account and the Push Notifications capability.\n`,
    );
    return out;
  },
};
