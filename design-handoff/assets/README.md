# Arquivos de arte

| Arquivo | Nome no catálogo iOS | Tamanho | Cor |
|---|---|---|---|
| `svg/mascot/run.svg` | `MascotRun` | 1373x1000 | uma cor, recolorir |
| `svg/mascot/walk.svg` | `MascotWalk` | 1130x1000 | uma cor, recolorir |
| `svg/mascot/zen.svg` | `MascotZen` | 988x800 | uma cor, recolorir |
| `svg/mascot/dance.svg` | `MascotDance` | 885x900 | uma cor, recolorir |
| `svg/mascot/waiter.svg` | `MascotWaiter` | 1103x900 | uma cor, recolorir |
| `svg/mascot/run-cycle/frame-1.svg` | `MascotRunFrame1` | 728x600 | uma cor, recolorir |
| `svg/mascot/run-cycle/frame-2.svg` | `MascotRunFrame2` | 728x600 | uma cor, recolorir |
| `svg/mascot/run-cycle/frame-3.svg` | `MascotRunFrame3` | 728x600 | uma cor, recolorir |
| `svg/mascot/run-cycle/frame-4.svg` | `MascotRunFrame4` | 728x600 | uma cor, recolorir |
| `svg/mascot/run-cycle/frame-5.svg` | `MascotRunFrame5` | 728x600 | uma cor, recolorir |
| `svg/mascot/run-cycle/frame-6.svg` | `MascotRunFrame6` | 728x600 | uma cor, recolorir |
| `svg/wordmark/roots.svg` | `Wordmark` | 1878x500 | uma cor, recolorir |
| `svg/wordmark/roots-without-first-o.svg` | `WordmarkMascotSlot` | 1878x500 | uma cor, recolorir |
| `svg/wordmark/letters/r.svg` | `LetterR` | 408x500 | uma cor, recolorir |
| `svg/wordmark/letters/o.svg` | `LetterO` | 372x500 | uma cor, recolorir |
| `svg/wordmark/letters/t.svg` | `LetterT` | 396x500 | uma cor, recolorir |
| `svg/wordmark/letters/s.svg` | `LetterS` | 385x500 | uma cor, recolorir |
| `svg/products/coffee.svg` | `ProductCoffee` | -4 -4 72 72 | cores fixas |
| `svg/products/bowl.svg` | `ProductBowl` | -4 -4 72 72 | cores fixas |
| `svg/products/sandwich.svg` | `ProductSandwich` | -4 -4 72 72 | cores fixas |
| `svg/confetti/leaf.svg` | `ConfettiLeaf` | 0 0 24 24 | cores fixas |
| `svg/confetti/seed-slice.svg` | `ConfettiSeed` | 0 0 24 24 | cores fixas |
| `svg/confetti/blueberry.svg` | `ConfettiBlueberry` | 0 0 24 24 | cores fixas |
| `svg/confetti/bean.svg` | `ConfettiBean` | 0 0 24 24 | cores fixas |
| `svg/effects/splash.svg` | `Splash` | 360x116 | uma cor, recolorir |
| `svg/stamp/stamp-sticker.svg` | `StampSticker` | -4 -4 56 58 | cores fixas |
| `svg/effects/wave.svg` | `(desenhar como Shape)` | 390x30 | separador, estica na largura |

- `ios/Assets.xcassets` já tem tudo isso, as cores e o ícone do app. **Junte** com o catálogo que existe no projeto; não apague o `AccentColor`, apenas troque a cor dele por `#653870`.
- As peças de "uma cor" são recoloridas: no iOS com `.renderingMode(.template)` e `.foregroundStyle`; na web com `mask-image` e `background: currentColor`.
- Os seis quadros de `mascot/run-cycle` têm o mesmo enquadramento. Não recorte as sobras, senão a corrida treme.
- `app-icon/` tem iPhone, Android e site. O Android só serve se um dia houver app nativo.
- `photos/` são recortes do vídeo da marca, com 480 × 480 px. Servem para desenvolver, não para publicar: peça as fotos originais.
- O mascote e o letreiro foram vetorizados a partir do vídeo. Se existir o arquivo original da marca, troque os SVG e mantenha os nomes.
