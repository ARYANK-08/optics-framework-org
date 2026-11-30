---
title: Keywords
summary: Every keyword you can use in a step, grouped by what it does.
---

A keyword is one action or check, such as `Press Element` or `Assert Presence`. Each row of a module is one keyword followed by its parameters. This page covers the rules every keyword shares, then lists all of them.

```csv title="modules/modules.csv"
module_name,module_step,param_1,param_2
Sign In,Enter Text,${email_field},ana@birch.example
Sign In,Press Element,${sign_in}
Sign In,Assert Presence,Welcome,20
```

## Keyword names

Write keyword names in Title Case in CSV and YAML files: `Press Element`, `Assert Presence`. In `optics live`, the MCP server and Python, the same keyword is written in snake_case: `press_element`, `assert_presence`.

The runner ignores capitalization and collapses spaces, so `Press Element`, `press element` and `press_element` all reach the same keyword. If you misspell a name, the error suggests the closest match. Run `optics list` to print every keyword name as you write it in a module.

## Parameters

Parameters are positional. They fill the keyword's parameters in the order shown in each parameter table on these pages. `optics list <keyword>` prints the same order in your terminal, with the CSV column of each parameter:

```terminal
$ optics list Press Element
Press Element
  param_1  element
  param_2  repeat = 1
  param_3  offset_x = 0
  param_4  offset_y = 0
  param_5  index = 0
  param_6  aoi_x = 0
  …
```

`optics dry_run` fails a step with E0403 when its values do not fit the keyword: a required value is missing, there are too many values, or a value in a column and a `name=value` set the same parameter.

To set a parameter by name, write `name=value`. This works only when `name` is a real parameter of that keyword. Use it to skip parameters you want to leave at their defaults:

```csv
Browse,Press Element,Trail Runner 2,index=1
```

Here `index=1` sets the fifth parameter of Press Element and leaves `repeat`, `offset_x` and `offset_y` at their defaults.

:::mistake
Leaving a cell empty doesn't skip a parameter. Empty cells are dropped, so the next value slides into the empty slot. `Press By Percentage,50,90,,tap_cta` sets `repeat` to `tap_cta` and fails. Write `Press By Percentage,50,90,event_name=tap_cta` instead.
:::

A value like `css=#cart` stays positional, because `css` is not a parameter name. When a keyword's first parameter is `element`, its first `text=`, `css=` or `xpath=` value is the element, unless you also write `element=`. For example, `Enter Text,text=Name,Ava` types `Ava` into the field `text=Name`. Values that start with `/`, `//` or `(` are never treated as named, and `==`, `!=`, `<=` and `>=` don't count as `=`.

### Every value is a string

Each keyword receives its parameters as text and converts them itself. Timeouts, counts, `index`, `repeat`, lengths and swipe percentages must be whole numbers. A decimal such as `2.5` fails the step. The exceptions are the `aoi_*` values and the `timeout` of Assert Text and Select Dropdown Option. Timeouts are always in seconds.

## Element arguments {#element-arguments}

Many keywords take an `element`. Optics looks at the text you pass and decides what kind of locator it is. The checks run in this order, and the first match wins:

| If the value… | Optics reads it as |
|---|---|
| starts with `text=` | Text to find on screen |
| starts with `text_only:` | Text to find with OCR (reading the screenshot) only, skipping the app's UI tree |
| ends with `.png`, `.jpg`, `.jpeg` or `.bmp` | An image file name to find on screen |
| starts with `css=` | A CSS selector |
| starts with `xpath=`, `/`, `//` or `(` | An XPath, a path through the app's UI tree |
| starts with `id:` | An id locator, which no element source supports |
| starts with `android.` or `xcui` | A UI class name |
| contains `[` and `]`, starts with `.`, starts with `#` followed by a letter, `_` or `-`, or starts with a tag such as `input`, `button`, `div` or `h1` followed by `[`, `#` or `.` | A CSS selector |
| anything else | Text to find on screen |

Text is matched against the app's UI tree first, then with OCR if you configured text detection. Image file names are matched by file name only, and Optics finds the file anywhere in your project folder. See [Text and images](/docs/elements/text-and-images) for how matching works.

:::mistake
Plain text that looks like another locator type is read as that type. `(optional)` starts with `(`, so it's read as an XPath. `Price [USD]` and `.com` are read as CSS selectors. Write `text=(optional)`, `text=Price [USD]` or `text=.com` to force text.
:::

Other pitfalls:

- `id:` locators always fail. No element source supports them. Use an XPath such as `//*[@resource-id="com.birch.shop:id/cart"]`.
- The `text=` prefix is understood by the Appium and Playwright element sources. OCR and Selenium search for the whole value, including `text=`, so use it only where you need it.
- The `xpath=` prefix works on Playwright and in web pages on Appium. Use a bare `//…` XPath for native apps and on Selenium.
- On Playwright, the prefixes `id=`, `label=`, `placeholder=`, `role=`, `data-testid=`, `data-test=` and `data-test-id=` also work. See [Locators for web pages](/docs/platforms/web#locators-for-web-pages).
- `.tif` and `.tiff` files aren't treated as images. Save templates as `.png`.
- On Samsung Tizen and LG webOS TVs, `text=` and `css=` locators search the app's DOM. `text=` matches the visible text, `aria-label`, `title` or `alt` of an element exactly. See [TV](/docs/platforms/tv#find-elements-and-move-focus).

Most of the time you pass `${name}` instead and define the locator in your elements file. See [Define elements](/docs/elements/define).

## Variables

A cell that is exactly `${name}` is replaced with the value of `name` from your elements file, from a step that kept it with [`store_as`](#store-as), or from [Run Loop or Invoke API](/docs/reference/keywords/flow).

When an element has several values, Optics tries each one in order until the element is found. It moves on only when the element isn't found. Any other error fails the step at once. If `name` isn't defined anywhere, the step fails before the keyword runs.

Each `${name}` inside a longer cell is replaced with the first value of `name` when the step runs. A cell can hold several variables, such as `${a}-${b}`. If a `name` is not defined, the step fails with error E0403. Write `$${name}` to keep the text `${name}` as it is.

```csv
Profile,Enter Text,${name_field},Hi ${first} ${last}!
Profile,Enter Text,${note_field},$${first}
```

With `first` set to `Ava` and `last` set to `Lee`, the first step types `Hi Ava Lee!` and the second step types `${first}`. Condition, Read Data and Evaluate use their own rules for `${name}`. See [Flow control keywords](/docs/reference/keywords/flow).

See [Variables](/docs/advanced/variables) for how values are stored and passed between steps.

## Areas of interest

Keywords that find one element take four optional parameters: `aoi_x`, `aoi_y`, `aoi_width` and `aoi_height`. They limit the search to a rectangle of the screen, in percent from 0 to 100. The defaults `0`, `0`, `100`, `100` mean the whole screen.

```csv
Checkout,Press Element,Pay now,aoi_y=50,aoi_height=50
```

This searches the bottom half of the screen only. Assertion keywords don't take an area of interest. See [Area of interest](/docs/elements/area-of-interest).

## Picking one of several matches

`index` picks which match to use when more than one element matches. It starts at `0`, the first match. `index=1` is the second match.

- Image matches are counted top to bottom, then left to right.
- On Appium, text matches are counted in UI tree order.
- On Playwright, visible matches of every kind of locator are counted in page order.
- On Appium, `index` doesn't apply to XPath in native apps. Write `(//android.widget.Button[@text="Add to cart"])[2]` to pick the second XPath match. XPath counts from 1.
- On Selenium, a non-zero `index` skips the native lookup, so only OCR and image matching can use it.

A text locator on Appium, or any locator on Playwright, can match more than one element. Then the log shows a warning, such as `'Add to cart' matches 6 elements; using the one at index 1.` Add `index=` or a more specific locator to pick another.

## Event names

Most action and app keywords take an optional `event_name`. When you set it, Optics records a timestamped event with that label right before the action. Events show in the live console and are sent to an events endpoint if you configured one. They never change whether a step passes.

## When action keywords wait {#action-keywords-dont-wait}

On Playwright, Press Element, Enter Text and the other action keywords wait for the element up to `element_timeout_ms`, which is 10 seconds by default. See [Timeouts](/docs/platforms/web#timeouts).

On Appium and Selenium, action keywords look at the current screen once. If the element is not there yet, the step fails at once. Put an assertion before an action when the next screen can be slow to load:

```csv
Search,Assert Presence,${search_bar},15
Search,Enter Text,${search_bar},Trail Runner 2
```

Use [Detect And Press](/docs/reference/keywords/actions#detect-and-press) for pop-ups that may or may not appear. See [Verification keywords](/docs/reference/keywords/verification).

## Keywords that never fail a step

These keywords pass even when you might expect a failure. Don't rely on them as checks.

- **Validate Screen** returns false when nothing is found but never fails.
- **Detect And Press** passes and skips the tap when the element doesn't appear.
- **Force Terminate App** on Appium logs any error and passes.
- **Swipe** and **Scroll** on Appium log driver errors and pass.
- **Assert Presence** and **Assert Visibility** pass without checking when every element you give is an `id:` locator or a class name.
- **Initialise Setup** does nothing.

## Store a result {#store-as}

Add `store_as=name` to a step to keep what the keyword returns in the variable `name`. Later steps read it as `${name}`, also in later test cases. A new value replaces the old value.

```csv
Product,Get Text,${price_label},store_as=price
Cart,Assert Text,${cart_total},${price}
```

These keywords return a value:

- Launch App, Get App Version and Get Driver Session Id
- Get Text, Execute Script and Execute Main Script
- Get Window Titles, Get Dialog Message and Wait For Download
- Assert Presence, Assert Visibility and Validate Screen, which return `True` or `False`, and Assert Equality, which returns `True`
- Capture Screenshot, Capture Pagesource, Get Interactive Elements and Get Screen Elements

Lists and objects are kept as JSON.

- `store_as=` with no name fails with error E0403 "store_as needs a name, e.g. store_as=balance."
- A keyword that returns nothing fails with error E0403 "Cannot store 'price': the keyword returned no value." Action keywords, Validate Element, Is Element and Assert Text return nothing.

Over [`optics serve`](/docs/reference/cli), MCP and [Python](/docs/create/python), the value is also returned to you.

## All keywords

### App management

| Keyword | What it does | Page |
|---|---|---|
| Launch App | Start the app or browser, or bring the app to the front | [Launch App](/docs/reference/keywords/app#launch-app) |
| Start Appium Session | Start a driver session without naming an app | [Start Appium Session](/docs/reference/keywords/app#start-appium-session) |
| Launch Other App | Switch to another app, deep link or URL | [Launch Other App](/docs/reference/keywords/app#launch-other-app) |
| Close And Terminate App | End the session and close the app or browser | [Close And Terminate App](/docs/reference/keywords/app#close-and-terminate-app) |
| Force Terminate App | Kill a specific app | [Force Terminate App](/docs/reference/keywords/app#force-terminate-app) |
| Get App Version | Read the installed app's version | [Get App Version](/docs/reference/keywords/app#get-app-version) |
| Get Driver Session Id | Return the current driver session id | [Get Driver Session Id](/docs/reference/keywords/app#get-driver-session-id) |
| Get Window Titles | List the titles of the windows or tabs | [Get Window Titles](/docs/reference/keywords/app#get-window-titles) |
| Switch Window | Go to a window or tab by its title | [Switch Window](/docs/reference/keywords/app#switch-window) |
| Close Window | Close a window or tab | [Close Window](/docs/reference/keywords/app#close-window) |
| Initialise Setup | Do nothing | [Initialise Setup](/docs/reference/keywords/app#initialise-setup) |

### Actions

| Keyword | What it does | Page |
|---|---|---|
| Press Element | Tap or click an element | [Press Element](/docs/reference/keywords/actions#press-element) |
| Press By Percentage | Tap a point given in percent of the screen | [Press By Percentage](/docs/reference/keywords/actions#press-by-percentage) |
| Press By Coordinates | Tap a pixel coordinate | [Press By Coordinates](/docs/reference/keywords/actions#press-by-coordinates) |
| Detect And Press | Tap an element only if it appears | [Detect And Press](/docs/reference/keywords/actions#detect-and-press) |
| Select Dropdown Option | Open a dropdown and pick an option | [Select Dropdown Option](/docs/reference/keywords/actions#select-dropdown-option) |
| Enter Text | Type into a field | [Enter Text](/docs/reference/keywords/actions#enter-text) |
| Enter Number | Type a number into a field | [Enter Number](/docs/reference/keywords/actions#enter-number) |
| Enter Text Direct | Type into the focused field | [Enter Text Direct](/docs/reference/keywords/actions#enter-text-direct) |
| Enter Text Using Keyboard | Type key by key, or press one special key | [Enter Text Using Keyboard](/docs/reference/keywords/actions#enter-text-using-keyboard) |
| Clear Element Text | Empty a text field | [Clear Element Text](/docs/reference/keywords/actions#clear-element-text) |
| Swipe | Swipe from a pixel point | [Swipe](/docs/reference/keywords/actions#swipe) |
| Swipe By Percentage | Swipe from a point given in percent | [Swipe By Percentage](/docs/reference/keywords/actions#swipe-by-percentage) |
| Swipe From Element | Swipe starting on an element | [Swipe From Element](/docs/reference/keywords/actions#swipe-from-element) |
| Swipe Until Element Appears | Swipe until an element shows up | [Swipe Until Element Appears](/docs/reference/keywords/actions#swipe-until-element-appears) |
| Scroll | Scroll the screen up, down, left or right | [Scroll](/docs/reference/keywords/actions#scroll) |
| Scroll From Element | Scroll starting on an element | [Scroll From Element](/docs/reference/keywords/actions#scroll-from-element) |
| Scroll Until Element Appears | Scroll until an element shows up | [Scroll Until Element Appears](/docs/reference/keywords/actions#scroll-until-element-appears) |
| Go Back | Go back one screen or one page | [Go Back](/docs/reference/keywords/actions#go-back) |
| Press Keycode | Send a hardware, system or remote key | [Press Keycode](/docs/reference/keywords/actions#press-keycode) |
| Execute Script | Run a driver command or browser JavaScript | [Execute Script](/docs/reference/keywords/actions#execute-script) |
| Execute Main Script | Run JavaScript in the main process of an Electron app | [Execute Main Script](/docs/reference/keywords/actions#execute-main-script) |
| Upload File | Give files to a file field or file chooser | [Upload File](/docs/reference/keywords/actions#upload-file) |
| Handle Dialogs | Accept or dismiss the dialogs that come next | [Handle Dialogs](/docs/reference/keywords/actions#handle-dialogs) |
| Get Dialog Message | Read the message of the last dialog | [Get Dialog Message](/docs/reference/keywords/actions#get-dialog-message) |
| Wait For Download | Wait for a download and save it | [Wait For Download](/docs/reference/keywords/actions#wait-for-download) |
| Get Text | Read an element's text | [Get Text](/docs/reference/keywords/actions#get-text) |
| Sleep | Wait a number of seconds | [Sleep](/docs/reference/keywords/actions#sleep) |
| Press Checkbox | Deprecated: use Press Element | [Press Checkbox](/docs/reference/keywords/actions#press-checkbox) |
| Press Radio Button | Deprecated: use Press Element | [Press Radio Button](/docs/reference/keywords/actions#press-radio-button) |
| Swipe Seekbar To Right Android | Deprecated: use Swipe From Element | [Swipe Seekbar To Right Android](/docs/reference/keywords/actions#swipe-seekbar-to-right-android) |

### Verification

| Keyword | What it does | Page |
|---|---|---|
| Assert Presence | Fail unless elements exist within a timeout | [Assert Presence](/docs/reference/keywords/verification#assert-presence) |
| Assert Visibility | Fail unless elements are on screen within a timeout | [Assert Visibility](/docs/reference/keywords/verification#assert-visibility) |
| Validate Element | Fail unless one element exists within a timeout | [Validate Element](/docs/reference/keywords/verification#validate-element) |
| Validate Screen | Check for elements without failing | [Validate Screen](/docs/reference/keywords/verification#validate-screen) |
| Is Element | Check that an element is visible, invisible, enabled, disabled, checked or unchecked | [Is Element](/docs/reference/keywords/verification#is-element) |
| Assert Text | Fail unless an element's text or a field's value is the expected text | [Assert Text](/docs/reference/keywords/verification#assert-text) |
| Assert Equality | Fail when two values differ | [Assert Equality](/docs/reference/keywords/verification#assert-equality) |
| Capture Screenshot | Take a screenshot | [Capture Screenshot](/docs/reference/keywords/verification#capture-screenshot) |
| Capture Pagesource | Save the current UI tree | [Capture Pagesource](/docs/reference/keywords/verification#capture-pagesource) |
| Get Interactive Elements | List the elements you can tap or type into | [Get Interactive Elements](/docs/reference/keywords/verification#get-interactive-elements) |
| Get Screen Elements | Take a screenshot and list every element | [Get Screen Elements](/docs/reference/keywords/verification#get-screen-elements) |

### Flow control

| Keyword | What it does | Page |
|---|---|---|
| Execute Module | Run another module | [Execute Module](/docs/reference/keywords/flow#execute-module) |
| Run Loop | Repeat a module a number of times or once per value | [Run Loop](/docs/reference/keywords/flow#run-loop) |
| Condition | Run a module only when a condition is true | [Condition](/docs/reference/keywords/flow#condition) |
| Read Data | Load a value from a CSV or JSON file or an environment variable | [Read Data](/docs/reference/keywords/flow#read-data) |
| Evaluate | Compute an expression and save the result | [Evaluate](/docs/reference/keywords/flow#evaluate) |
| Date Evaluate | Add or subtract days from a date and save it | [Date Evaluate](/docs/reference/keywords/flow#date-evaluate) |
| Invoke API | Call an HTTP API and save values from the response | [Invoke API](/docs/reference/keywords/flow#invoke-api) |

## Deprecated keywords

Press Checkbox and Press Radio Button still work but log a warning. Use [Press Element](/docs/reference/keywords/actions#press-element) instead. Swipe Seekbar To Right Android fails on Appium. Use [Swipe From Element](/docs/reference/keywords/actions#swipe-from-element) instead.

## Where each keyword works

- **CSV and YAML suites, `optics live` and `optics serve`** have every keyword on this page.
- **The MCP server** gives a small set of core tools by default. Its `run_keyword` tool runs most other keywords, but not the flow control keywords. See [MCP server](/docs/reference/mcp).
- **Python and Robot Framework** have every keyword except Execute Module, Initialise Setup and the three deprecated ones. Some parameters differ. See [Write tests in Python](/docs/create/python).
- **`optics generate`** skips flow-control keywords and a few others when it converts a suite to code.

## Python and Robot Framework only

These keywords exist only in the [Python library](/docs/create/python) and the [Robot Framework library](/docs/create/robot). The CSV and YAML runner reports them as unknown keywords.

| Keyword | What it does |
|---|---|
| Setup | Create a session from a config dictionary or YAML text |
| Setup From File | Create a session from a config file |
| Quit | End the session |
| Add Element | Add a value to a variable, after any values it already has |
| Get Element Value | Return the list of values for a variable |
| Add API | Load API definitions for Invoke API |
| Add Module | Define a module for Run Loop and Condition |
| Add Testcase | Set the session's test cases |
| Add Error Definitions | Add on-screen error definitions |
| Capture And Detect Errors | Check the current screen for defined errors and return any matches |
| Add Popup Rules | Add [popup rules](/docs/advanced/popups) to the session. A rule replaces the one with the same name |
| Get Popup Events | Return each popup check of the session, with the rule, action, verdict and evidence |
| Get Popup Summary | Return one line of counts for each rule, then one line for each popup with no rule |
| Press Element With Index | Press Element with an index |
