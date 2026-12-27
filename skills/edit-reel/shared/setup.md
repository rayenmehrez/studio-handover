# Setup, one time

`reel doctor` shows what is missing. `reel setup` prints what it would install and changes nothing. `reel setup --yes` installs it.

Ask **one** question first, in their language: what will be installed, that it is free, the size (about 900 MB in all: a 488 MB file that understands speech, 200 MB that cut the person out of the picture, and the tools that draw the video), and that it happens only once. Go on only after a yes.

| If | Then |
|---|---|
| `node` is not found | Mac with Homebrew: `brew install node`. Windows: `winget install --id OpenJS.NodeJS.LTS -e`. Put it in the same question |
| Mac without Homebrew | Setup stops and says so. Ask them to download the installer (the file that ends in `.pkg`) from https://github.com/Homebrew/brew/releases/latest, open it, and tell you when it is done. It asks for the password of the Mac, which they type there and never here |
| Windows without `winget` | Ask them to install "App Installer" from the Microsoft Store |
| Something was just installed but is not found | Ask them to close the Claude app fully, open it again and send the message again |
| Only "Cut-out of the person" is missing | Everything still works, with plainer pictures: nobody is a sticker and words do not go behind the head. Offer it once |
| A download is blocked | Say which one. Do not try to go around a company or school block |
| `reel` runs in the cloud instead of on their computer | The video is not there. Ask them to choose **Local** when they open Code |

Less than 3 GB free on the disk: say so before you download.
