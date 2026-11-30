---
title: Glossary
summary: Learn the terms used across the Optics docs.
---

Terms are listed alphabetically. Each entry links to the page that explains it in full.

## A

### Accessibility tree {#accessibility-tree}

The accessibility tree is the list of buttons, fields and texts that an operating system gives to screen readers. On a desktop, Optics reads it as the [UI tree](#ui-tree) of the app. See [Test desktop apps](/docs/platforms/desktop#find-elements).

### AOI (area of interest) {#aoi}

An AOI, or area of interest, is a rectangle that limits where Optics looks for an element, given as percentages of the screen from 0 to 100. Use it when the same text or icon appears in several places. See [Search part of the screen](/docs/elements/area-of-interest).

### Appium {#appium}

Appium is the open-source automation server Optics uses to drive Android, iOS, TV and desktop apps. You run the Appium server yourself, and Optics connects to it at the `url` in `config.yaml`. See [Drivers](/docs/reference/engines#drivers).

### appium-xa11y-driver {#appium-xa11y-driver}

appium-xa11y-driver is the Appium driver that Optics uses for desktop apps on macOS, Linux and Windows. It runs on the [Host](#host) with Appium. Set `automationName: Xa11y` to use it. See [Test desktop apps](/docs/platforms/desktop).

## B

### BLE driver {#ble}

The BLE driver drives a phone or computer through an airhand USB dongle that the device sees as a Bluetooth keyboard and pointer, or a touch screen on Android. It needs no app on the device, so it works where automation software is not allowed. A camera watches the screen, and Optics finds elements with OCR and image matching. See [Production devices](/docs/platforms/production).

### Browser profile {#browser-profile}

A browser profile is the set of sign-ins, cookies and settings that Chrome or Edge keeps for one person. Set `profile` in the Playwright capabilities, and Optics starts the browser with a temporary copy of it. See [Start signed in with a browser profile](/docs/platforms/web#start-signed-in-with-a-browser-profile).

## C

### Capabilities {#capabilities}

Capabilities are the settings Optics passes to a driver when it starts a session, such as the device name, the app to open or the browser to use. They go under `capabilities` for each driver in `config.yaml`. See [driver_sources](/docs/reference/config#driver-sources).

### Chord {#chord}

A chord is a key combination, such as `cmd+s` or `ctrl+shift+t`. On a desktop, Press Keycode takes a chord. `primary` is Cmd on macOS and Ctrl on Linux and Windows. See [Press keys and key combinations](/docs/platforms/desktop#press-keys-and-key-combinations).

### config.yaml {#config-yaml}

`config.yaml` is the settings file in each project. It says which driver to use, how to look at the screen, and how to log and report. See [config.yaml](/docs/reference/config).

### CSV {#csv}

CSV (comma-separated values) is the plain-text table format most Optics suites use, one row per step. Any spreadsheet app or text editor can open it. See [Choose CSV or YAML](/docs/create/write#choose-csv-or-yaml).

## D

### Driver {#driver}

A driver is the engine that controls the target: Appium for phones, TVs and desktop apps, Playwright or Selenium for browsers, or the BLE driver for locked-down devices. You enable one under `driver_sources` in `config.yaml`. See [Drivers](/docs/reference/engines#drivers).

### Dry run {#dry-run}

A dry run, started with `optics dry_run`, checks a project for unknown keywords, missing modules, wrong keyword parameters and undefined variables without tapping or typing anything. It does not check locators, the app or the device. Run one before every commit. See [`optics dry_run`](/docs/reference/cli#optics-dry-run).

## E

### Element {#element}

An element is a name for something on screen, such as `sign_in`, plus one or more values that tell Optics how to find it. Steps refer to it as `${sign_in}`. See [Define elements](/docs/elements/define).

### Element source {#element-source}

An element source is a way for Optics to look at the screen: ask the app for an element, read its UI tree, or take a screenshot. Each driver has its own, listed under `elements_sources` in `config.yaml`. See [Element sources](/docs/reference/engines#element-sources).

### Elements file {#elements-file}

An elements file is a CSV whose header is `Element_Name,Element_ID`, in any case, listing each element's name and values. The project template keeps it in `test_data/elements.csv`. See [Elements](/docs/reference/files#elements).

### Engine {#engine}

An engine is an optional add-on that gives Optics a capability: a driver, an element source, an OCR engine, image matching or an AI model. You install engines with `optics setup` and turn them on in `config.yaml`. See [Engines and extras](/docs/reference/engines).

### Error definition {#error-definition}

An error definition is a row in a CSV that names a message your app shows when something goes wrong, such as "Something went wrong". At the end of a run, Optics checks the last screen for these messages and reports any it finds. See [Catch error screens](/docs/run/error-detection).

### Execution output {#execution-output}

The execution output is the `execution_output/` folder in a project, where each run writes its JUnit report, screenshots and logs. See [Outputs](/docs/reference/files#outputs).

### Extra {#extra}

An extra is the pip name for an optional engine, such as `appium`, `rapidocr` or `gemini`, installed with `optics setup --install <name>` or `pip install "optics-framework[<name>]"`. Bundles such as `web`, `llm` and `all` install several at once. See [Engines and extras](/docs/reference/engines).

## F

### Fallback {#fallback}

A fallback is a second (or third) value for an element that Optics tries when the first one isn't found. For example, an element can have an XPath, then its text, then an image. See [How Optics finds elements](/docs/elements/).

## H

### Host {#host}

The Host is the computer that shows the desktop app under test. Appium and appium-xa11y-driver run on it. Optics runs on the Host or connects to it from another computer. See [Set up the Host](/docs/platforms/desktop#set-up-the-host).

## I

### Image detection {#image-detection}

Image detection finds an element by matching a small picture of it, called a template, against a screenshot. Turn it on with `templatematch` under `image_detection` in `config.yaml`. See [Turn on image matching](/docs/elements/text-and-images#turn-on-image-matching).

### Include and exclude {#include-exclude}

Include and exclude pick which test cases a run includes or skips, by name. Give them as `--include` and `--exclude` on the command line, or as lists in `config.yaml`. See [Run only some test cases](/docs/create/organise#run-only-some-test-cases).

### Index {#index}

An index picks one of several matches for the same element, counting from 0, as in `index=1` for the second match. See [Pick one of several matches](/docs/elements/define#pick-one-of-several-matches).

## J

### JUnit report {#junit-report}

The JUnit report is `junit_output.xml`, an XML file of every test case's result that CI systems such as GitHub Actions and Jenkins can display. Optics writes it to the execution output after every run. See [Read the results](/docs/run/results).

## K

### Keyword {#keyword}

A keyword is one action or check that a step performs, such as `Press Element`, `Enter Text` or `Assert Presence`. Run `optics list` to see them all. See [Keywords](/docs/reference/keywords/).

## L

### LLM {#llm}

An LLM (large language model) is the AI model behind plain-English mode and self-heal. Optics works with Gemini, Claude and OpenAI, plus OpenAI-compatible servers such as OpenRouter or Ollama, configured under `llm_models` in `config.yaml`. See [llm_models](/docs/reference/config#llm-models).

### Locator {#locator}

A locator is a value that tells Optics how to find an element: an XPath, visible text, a CSS selector or an image file name. Locators live in the elements file. See [Choose the kind of value](/docs/elements/define#choose-the-kind-of-value).

## M

### MCP {#mcp}

MCP (Model Context Protocol) is an open standard that lets AI agents use outside tools. `optics mcp` starts an MCP server that gives an agent Optics keywords as tools. See [Let your AI agent build tests](/docs/create/agent).

### Module {#module}

A module is a named, reusable list of steps, such as *Sign In* or *Add To Cart*. Test cases are made of modules. See [Modules](/docs/get-started/concepts#modules).

## N

### NOT_RUN {#not-run}

`NOT_RUN` is the status of a step or test case that did not start, because an earlier failure or a stop kept it from running. It shows in `junit_output.xml`. See [What each outcome writes](/docs/run/results#what-each-outcome-writes).

## O

### OCR {#ocr}

OCR (optical character recognition) reads text from a screenshot. Optics uses it to find text the UI tree doesn't contain, such as words drawn inside an image. See [Turn on OCR](/docs/elements/text-and-images#turn-on-ocr).

## P

### Page source {#page-source}

The page source is the app's or web page's UI tree written out as text: XML on Android and iOS, HTML on the web. Optics searches it for XPaths and text before it falls back to screenshots. See [How Optics finds elements](/docs/elements/).

### Plain-English mode {#plain-english-mode}

Plain-English mode is the part of `optics live` where you type a goal in plain English and an AI model works out the steps. Press [[Ctrl]]+[[N]] to switch to it. See [Describe a test in plain English](/docs/create/describe).

### Playwright {#playwright}

Playwright is a browser automation library that Optics uses as a driver for web testing. It needs no separate server. See [Web](/docs/platforms/web).

### Preflight {#preflight}

The preflight is the check `optics execute` runs before a test starts, to make sure the Appium or Selenium server answers and an Android device is connected. Set `OPTICS_SKIP_PREFLIGHT=1` to skip it. See [`optics execute`](/docs/reference/cli#optics-execute).

### Project {#project}

A project is a folder that holds one suite: its `config.yaml`, test cases, modules and elements. Optics finds files anywhere in the folder by their header row. See [Project files](/docs/reference/files).

## S

### Secret masking {#secret-masking}

Secret masking is the rule that Optics writes `****` in place of a secret in the console, the logs and the reports. A value is secret when its name has a word such as `token`, `password` or `key`. See [Use environment variables and project paths](/docs/reference/config#use-environment-variables-and-project-paths).

### Selenium {#selenium}

Selenium is a browser automation tool that Optics can use as a driver for web testing, through a Selenium server or Grid. It supports Chrome and Firefox. See [Web](/docs/platforms/web).

### Self-heal {#self-heal}

Self-heal is an optional feature in which an AI model looks at the screen and tries to finish a step when Optics can't find its element. Turn it on with `ai_self_heal: true`. See [Recover failing steps with AI self-heal](/docs/elements/self-heal).

### Session {#session}

A session is one connection between Optics and a device or browser, from when the driver starts until it closes. Each `optics execute` run, `optics live` session or API session has its own. See [What happens during a run](/docs/get-started/concepts#what-happens-during-a-run).

### Step {#step}

A step is one row in a module: a keyword plus the values it needs, such as `Enter Text,${search_bar},Trail Runner 2`. See [Write the steps as modules](/docs/create/write#write-the-steps-as-modules).

### store_as {#store-as}

`store_as=name` is a cell that keeps the value a keyword returns, such as the text from Get Text. Later steps use it as `${name}`. See [Keep a value for later](/docs/advanced/variables#keep-a-value-for-later).

### Suite {#suite}

A suite is all the test cases in one project, run together by `optics execute`. See [how to organize a suite](/docs/create/organise).

### Suite Setup and Suite Teardown {#suite-setup}

Suite Setup and Suite Teardown are test cases with special names. Suite Setup runs once before every other test case, and Suite Teardown runs once after them, so they're the place to open and close the app. See [Setup and teardown](/docs/reference/files#setup-and-teardown).

## T

### Template (image) {#template}

A template is a cropped picture of an element, such as an icon, that image detection looks for on a screenshot. Refer to it by file name in the elements file. See [Capture a good template](/docs/elements/text-and-images#capture-a-good-template).

### Test case {#test-case}

A test case is a flow you want to check, made of modules run in order, such as *Shopper can check out*. Each test case passes or fails on its own. See [Test cases](/docs/get-started/concepts#test-cases).

### Text detection {#text-detection}

Text detection finds an element by reading the text on a screenshot with an OCR engine, such as Apple Vision or RapidOCR. Turn it on under `text_detection` in `config.yaml`. See [Turn on OCR](/docs/elements/text-and-images#turn-on-ocr).

## U

### UI tree {#ui-tree}

The UI tree is the structure of everything an app or web page shows, with each element's type, text and id. Optics reads it through the [page source](#page-source). See [How Optics finds elements](/docs/elements/).

## V

### Variable {#variable}

A variable is a named value written as `${name}` in a step, defined in the elements file or kept by a step with `store_as`. Optics replaces it in a whole cell and inside other text. See [Variables](/docs/advanced/variables).

## X

### XPath {#xpath}

An XPath is a path through the app's UI tree that points to one element, such as `//*[@resource-id='login']`. It's the fastest and most precise kind of locator. See [XPath](/docs/elements/define#xpath).
