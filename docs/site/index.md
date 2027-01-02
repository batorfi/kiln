---
type: Explanation
title: The documentation of KILN
description: Where to begin, and what is where.
nav_order: 0
nav_exclude: true
tags: [everybody]
---

<div class="k-home" markdown="1">

# A software factory you own

Agents research, design, write and verify. Independent judges check the work. At every gate the work stops until you decide.

<div class="k-ways">
<a href="understand/what-is-an-ai-software-factory.html"><strong>What is this?</strong><span>The idea, why it may be worth the effort, and when it isn’t. You need no command for it.</span><em>About 25 minutes →</em></a>
<a href="get-started/install-kiln.html"><strong>I want to use it</strong><span>Install KILN, set up your project and decide your first gate. Then learn the concepts one by one.</span><em>About an hour →</em></a>
<a href="the-key-concepts/kiln-on-one-page.html"><strong>How is it built?</strong><span>The concepts, the pipeline and the architecture, with the choices we didn’t take.</span><em>For engineers →</em></a>
</div>

![The twelve gates in four groups. Choose: Roadmap. Agree: Concept, Architecture, Experience design, Specification, Work plan. Build and prove: Implementation, Code review, UI review, Verification. Release: Documentation, Merge.](pictures/the-twelve-gates.svg)

A feature passes up to twelve gates, and at each one a person decides. Experience design and UI review are left out when the feature changes no screen.

## All parts

<ul class="k-parts">
{% assign tops = site.html_pages | where_exp: "p", "p.nav_order" | sort: "nav_order" %}{% for p in tops %}{% unless p.parent or p.url == "/" %}<li><a href="{{ p.url | relative_url }}">{{ p.title }}</a><span>{{ p.description }}</span></li>
{% endunless %}{% endfor %}</ul>

KILN {{ site.kiln_version }} runs on Macs with Apple silicon.

</div>
