# AssetCues sign-in screen

A full-page sign-in screen in two plain files, `signin.css` and `signin.js`. No build step, no library, and it works when the page is opened as a local file.

It shows a card with a blue panel on one side and a password box on the other. When it opens, the blue panel sweeps in from the card's side with a curved, bending edge, then the words and the password box fade in. While it waits, glossy balls drift on the panel and follow the mouse a little. When the password is right, the blue panel sweeps across the whole card, a tick appears, and the screen fades away onto the page.

Open `demo.html` to try it on its own. The demo's password is the word `demo`.

## What it does and does not do

- It draws the screen, plays the animation and tells the page when the password was right.
- It holds **no password**. The page gives it a `verify` function, and that function decides whether a typed password is right.
- It knows nothing about the page behind it. Hiding that page while the screen is up is the page's job.

## Using it in a page

```html
<link rel="stylesheet" href="signin/signin.css" />
<script src="signin/signin.js"></script>
<script>
  var screen = AssetCuesSignin.create({
    appName: 'Audit AI',
    logoSrc: 'assetcues-logo.png',
    heading: 'Welcome back',
    tagline: 'AssetCues AI Modules',
    title: 'Sign in',
    verify: function (password) {
      // Return true or false, or a Promise of one of them.
      return checkPasswordSomehow(password);
    },
    onUnlock: function () {
      // The password was right: show the page now.
    }
  });
  screen.open();
</script>
```

## Settings

| Setting | What it is | Default |
|---|---|---|
| `verify` | Function that gets the typed password and returns `true` or `false`, or a Promise of one. | required |
| `onUnlock` | Called when the password was right, as the screen starts to fade. Show the page here. | none |
| `onClosed` | Called when the screen is gone. | none |
| `appName` | Used in the default sub-title. | `this app` |
| `logoSrc`, `logoAlt` | Logo above the title. No logo is shown without `logoSrc`. | none |
| `heading` | Large words on the blue panel. | `Welcome back` |
| `tagline` | Small line under the heading. | none |
| `title` | Title above the password box. | `Sign in` |
| `subtitle` | Line under the title. | `Enter the access password to use {appName}.` |
| `passwordLabel` | Label of the password box. | `Password` |
| `buttonLabel` | Text of the button. | `Unlock` |

All words are shown as plain text, never as HTML.

## What `create` gives back

| Call | What it does |
|---|---|
| `open()` | Shows the screen with an empty, hidden password box. Also used to lock again. |
| `close()` | Hides the screen at once, without the animation and without calling `onUnlock`. |
| `isOpen()` | `true` while the screen is up. |
| `element` | The screen's outer element. |

## Behaviour

- **Empty or wrong password:** a message under the box, and the card shakes.
- **Eye button:** shows or hides the typed password. The box goes back to hidden each time the screen opens or closes.
- **Narrow windows (760 px or less):** the blue panel becomes a band on top and sweeps downward.
- **Opening:** about 1.1 seconds for the panel to sweep in. The password box can be typed in from the start, and a password sent during the sweep works.
- **Balls:** drift on their own; with a mouse (not touch) they also shift a little towards the pointer.
- **Animations turned off** (`prefers-reduced-motion`): no sweeps, no drifting; the screen appears still and just goes away.
- **Keyboard:** the Tab key stays inside the screen while it is up.
- From the right password to the page showing takes about 1.3 seconds.

## Changing the look

Every class starts with `acs`, so the styles touch nothing else on the page. Colours are set as values on `.acs` and can be changed from the page's own stylesheet:

```css
.acs {
  --acs-blue-1: #4A68CC;  /* panel, top-left */
  --acs-blue-2: #374EA1;  /* panel, middle; also the button */
  --acs-blue-3: #2A3B84;  /* panel, bottom-right */
  --acs-page: #F4F6FB;    /* page behind the card */
  --acs-z: 100;           /* stacking order of the screen */
}
```

The font is taken from the page.

## Moving it to another project

Copy this folder. Nothing in it depends on the rest of this repository; `demo.html` only borrows the logo one folder up.
