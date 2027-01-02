---
type: Explanation
title: Security and privacy
description: What KILN protects, from whom, with which means, and where its protection ends.
parent: The architecture
nav_order: 6
tags: [engineer, security, architecture]
minutes: 8
before: The record and its views
status: stable
---

# Security and privacy

KILN mainly protects you from two things: from a model that does something you didn't want, and from text that leaves your machine unnoticed. It doesn't protect you from somebody who already controls your user account.

![Three areas one inside the other. Outside: models and services elsewhere, which get only what the policy allows. Then your user account, in which KILN, your keys and your own folders are. Inside it a closed space for commands that run code written by a model: no network, no keys, only the copy of the project.](../pictures/three-areas-of-trust.svg)

## Whom we trust with what

| Who | What KILN assumes | What follows |
|---|---|---|
| A model | It can be wrong, or be misled by a text it reads | It gets no command line and can't decide |
| Code that a model wrote | It may do anything | It runs in a closed space |
| A provider of models | It may keep what it gets | Your policy says what it gets |
| A web page that you visit | It may try to reach KILN | It lacks the secret, and is refused |
| Another AI agent on your Mac | It means well and misunderstands | It prepares, and you confirm |
| Colleagues | They may make mistakes, and lose a key | Each act is signed, and you accept a key once by comparing it |
| You | You are who you say you are | KILN has no password for you |

## A model that is misled

A page on the web, a comment in the code or an issue can contain "ignore your instructions and do this". Nobody has a safe way to prevent a model from following it. So KILN limits what it could do by that:

- It can write only in the copy of your project, or only in one document.
- It can't send anything. Only KILN reaches the network.
- It can't approve. A judge can only object, and a person decides.
- What it built is checked by others that haven't read the same page.

What remains: it can write a wrong sentence or harmful code that looks good. **Reading the changes is your part**, and no tool takes it from you.

## The closed space for commands

Tests are code that a model wrote a minute ago. On macOS KILN runs them with the sandbox of the system:

- no network, except what you allow for this project,
- writing only in the copy of the project and a temporary folder,
- of your home folder only the copy and the tools can be read,
- no keys of KILN's in the environment.

Such rules are easy to get wrong. Three of our own let programs out. So KILN doesn't trust them by reading: on each machine it first **tries to get out**, and only if nothing got out does it count as closed.

> **Careful.** It is a strong fence and not a virtual machine. An error in macOS could open it. For very delicate work take a machine with nothing to lose on it.

## The door in the browser

The pages are served only on `127.0.0.1`. Each request needs a secret of 256 random bits, and KILN checks where the request comes from. Whatever changes something must carry the secret in a header, which a foreign web page can't add. The pages load nothing from elsewhere. Text from models and files is shown as text and never run.

## Keys

- KILN never asks for a key and never stores one. It reads keys from your environment, or takes the sign-in that `git` or `gh` has.
- Settings with a key in them are refused.
- Before a request goes out and before a branch is sent, KILN looks for what looks like a key.
- Its message says where it found one, and never shows it.

The search knows the forms of well-known keys and lines such as `password = …`. An unusual one can slip through.

## Other AI agents

An agent such as Claude Code may ask only about the factories you allowed. KILN knows it by marks that it sets in its environment. **A program that removes these marks on purpose passes for you.** So this protects you from mistakes and not from malice. Give no program a free hand on your account that you don't trust.

## Where the protection ends

- **Your user account.** Whoever can use it can read the store, decide, and change files. Lock your screen and encrypt your disk.
- **What others do with your text.** KILN can choose a host by what it promises. It can't check it.
- **New libraries.** When a feature adds a package, you allow the command that fetches it. Whether the package is good, KILN doesn't know.
- **An outside examination.** Nobody has made one of KILN yet. What you read here are our own tests.

If you find a weakness, please keep it out of public and [report it privately](https://github.com/batorfi/kiln/security/advisories/new) at GitHub. Only the people who maintain KILN see it there. You need a GitHub account.
