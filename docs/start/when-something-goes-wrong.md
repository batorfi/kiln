# When something goes wrong

Two lines help in most cases. The first says what your Mac has and what is missing. The second says what is wrong in your workshop.

```sh
kiln doctor
kiln health
```

## The terminal does not find `kiln`

Open a new terminal window first. A window that was open during the installation does not know KILN yet. If that does not help, your terminal does not look into `~/.local/bin`. Put this line at the end of `~/.zshrc`, and open a new window:

```text
export PATH="$HOME/.local/bin:$PATH"
```

## The browser shows nothing, or does not know you

KILN has to run. Start it, and open the address that it prints:

```sh
kiln owner
```

The address holds a secret that belongs to you. Do not pass it on.

## A feature stands still

This happens when a model does not answer, when the money is used up, or when a command fails again and again. Nothing is lost. See why:

```sh
kiln now
kiln feature go-on
```

The second line says what happened and how it can go on. Then choose:

| You type | What happens |
|---|---|
| `kiln feature go-on again` | The same step once more. Right after you have added credit or started Ollama |
| `kiln feature go-on again --hint "…"` | The same, with a hint from you |
| `kiln feature go-on model <model>` | Another model does this step |
| `kiln feature go-on self` | You do this part yourself, and KILN goes on after it |
| `kiln feature go-on end` | The feature ends. What was made stays in its branch |

## The money does not cover the next request

OpenRouter holds back the most that an answer could cost, which is more than it costs in the end. So KILN can stop although a little is left. Add credit at OpenRouter, or raise the limit of your key there. Then `kiln feature go-on again`.

## Ollama does not answer, or is very slow

Look whether Ollama runs, and whether the model fits:

```sh
kiln doctor
```

A model that is larger than the free memory makes the whole Mac slow. Take a smaller one under **Models & policy**, or let a judge run elsewhere.

If KILN says that Ollama runs a model "outside KILN's residency path", another program uses Ollama at the same time. End that program, or wait for it, and let the feature go on.

## KILN was ended, or the Mac was switched off

Start it again with `kiln owner`. It goes on with the step that was running. What was decided stays decided.

## An update is not right

```sh
kiln update --back
```

If a new version does not start at all, KILN goes back by itself and says so.

## KILN is to go

End it first with Ctrl+C. Then:

```sh
kiln uninstall
```

Your folder `~/kiln` stays. If you want to be rid of that too, look into it first: your factories and their records are in there.

## Tell us

Write to us at [github.com/batorfi/kiln/issues](https://github.com/batorfi/kiln/issues). Say what you did, what you expected, what happened, and your version (`kiln --version`).

This line writes a file about the state of KILN. It first shows what goes into it:

```sh
kiln health bundle
```

It holds no code and no documents, but it names your Mac. Look at it before you send it. KILN sends nothing by itself.
