# Glasswave OS 0.1

A Debian 13 based Linux system with its own glass desktop: top bar, dock, app launcher
(Super+Space), clock and calendar widgets. Boots live from USB and can be installed.

This folder is the recipe. The ISO is produced by building it (needs internet).

## Build on GitHub
1. Create a repository and upload everything in this folder, including `.github`.
2. Open the Actions tab and wait for "Build ISO" to finish.
3. Download the `glasswave-iso` artifact and unzip it.

## Or build with Docker
    docker run --rm --privileged -v "$PWD:/src" -w /src debian:trixie sh ./build.sh

## Try it
Make a virtual machine (VirtualBox, VMware, QEMU) with 4 GB RAM, 25 GB disk, 3D
acceleration on, and boot `glasswave.iso`. For real hardware, write it to a USB stick
with Rufus or balenaEtcher (this erases the stick). Installing can erase disks, so back up first.

## Limits
- The glass bends the wallpaper only, not the windows of other programs.
- Without WebGL 2 the desktop falls back to a plain blur.
- The installer (Calamares) still shows Debian branding.
- Secure Boot may need to be turned off.

## Credits
The glass shader (`ui/glass.js`) is from https://github.com/hellomyfriend19/BubuOS,
MIT licence, see `LICENSE.glass-shader`. Glasswave OS is not the BubuOS app and is not
affiliated with its author.
