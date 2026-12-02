# Juego de Armas: Desarmado — Reglas v0.4

> **Fuente única de verdad de la versión digital.** Si el código y este archivo no coinciden, uno de los dos tiene un bug: se corrige y se anota en el historial (al final).
>
> Base: documento original `Proyecto Juegos de mesa.docx` (se usa la **versión B**, la lista final del documento) + decisiones de Hugo del 27-11-2026.
> Las reglas marcadas con **[revisar]** las decidió Claude para poder programar; están abiertas a cambio.

## 1. Resumen

- 2 a 6 jugadores. Cada uno empieza con **10 PV**, **5 cartas** y **desarmado** (usa Puños).
- Gana el último jugador con PV. Si los últimos jugadores caen a la vez, es **empate**.

## 2. Mesa y proximidad

- Los jugadores se sientan en círculo. Al empezar cada partida (y en cada revancha) las posiciones en la mesa se sortean al azar. El turno pasa al siguiente asiento (sentido horario en pantalla).
- **Cercano**: el jugador inmediatamente a tu izquierda o a tu derecha (contando solo a los vivos). **Lejano**: todos los demás.
- Con 2 o 3 jugadores todos son cercanos: no existen lejanos. Es injusto para el Arco y el Ataque Lejano, pero se deja así por ahora.
- La proximidad es mutua y se recalcula cuando alguien es eliminado (el círculo se cierra).
- Maldiciones que cambian la proximidad: **Relegado** (lejano para todos) gana sobre **Vecino** (cercano para todos). **[revisar]**

## 3. Armas

| Arma | Cercano | Lejano | Efecto |
|---|---|---|---|
| Puños | 1 | 0 | Por defecto si no tienes arma. |
| Espada | 3 | 0 | — |
| Daga | 2 | 3 | Si usas una carta de Escudo (Escudo o Escudo Rebote), pierdes la Daga: vuelve al Cofre. |
| Arco | 1 | 3 | — |
| Hacha | 5 | 3 | Tras atacar con ella quedas **Postrado**: pierdes tu próximo turno completo. |
| Mangual | 1 | 2 | Sus ataques no se pueden bloquear con Escudo ni Escudo Rebote. |
| Garrote | 2 | 1 | Cuando golpea y hace daño, robas 1 carta. |

- **Dado de Armas**: d6 con Espada, Daga, Arco, Hacha, Mangual y Garrote.
- **Cofre de Armas**: las armas que nadie tiene.
- Solo puedes tener 1 arma. Si consigues otra, la anterior vuelve al Cofre.

## 4. Turno

1. **Inicio.** Si estás Postrado, pierdes el turno entero y se quita el marcador.
2. **Fase de dado de armas (opcional).** Lanza el Dado de Armas:
   - sale el arma que ya tienes: no pasa nada;
   - el arma está en el Cofre: la equipas;
   - el arma la tiene otro jugador: se la robas (él queda con Puños).
   - Lanzar el dado es **gratis en cada turno** (no pierdes ninguna fase aunque ya tengas arma), pero es opcional: puedes conservar tu arma actual.
3. **Fase de robo.** Robas 1 carta.
4. **Fase de jugar carta (opcional).** Juegas 1 carta de cualquier tipo excepto Defensa. Armadura, Maldición y Bendición cuentan como tu carta del turno.
5. **Fase de atacar (opcional).** Atacas a 1 rival con tu arma actual (o Puños). Con **Brincón**, puedes realizar 2 ataques este turno. Si hay un rival **Fijado**, debes atacarlo a él.
6. **Final del turno.** Si usaste **Decidido**, tu arma temporal vuelve al Cofre. Si tienes más de 7 cartas, descartas hasta quedarte con 7.

- **Mazo vacío:** se baraja el descarte (todo lo que no está en uso) y forma el mazo nuevo.
- Se puede jugar una carta aunque no tenga efecto (por ejemplo, Contagioso sin maldiciones). **[revisar]**

## 5. Combate

### 5.1 Daño de un ataque, en este orden

1. Daño del arma del atacante según la proximidad del objetivo.
2. ×2 si el atacante tiene **Francotirador** y el objetivo es lejano (se consume).
3. +2 por cada **Determinación** acumulada (se consume) y +1 si el atacante tiene **Super Fuerte** (se suma aunque el daño base sea 0). **[revisar]**
4. Defensa del objetivo, si juega una.
5. La armadura absorbe el daño. Los PA **se gastan**; al llegar a 0 la armadura se destruye.
6. El daño que queda se resta de los PV.

- El daño de un ataque se calcula al declararlo. **[revisar]**

### 5.2 Bloquear y esquivar

- **Bloquear** = Escudo, Escudo Rebote y Contraataque.
- **Esquivar** = Esquiva. No cuenta como bloqueo.
- **Mangual**: no le afectan Escudo ni Escudo Rebote. Contraataque y Esquiva sí funcionan.
- **Rompe Escudos**: tus ataques no se pueden bloquear; solo esquivar.
- **Debilucho**: cuando te bloquean un ataque, pierdes 1 PV. Si te lo esquivan, no.

### 5.3 Defensas

- Solo el objetivo del ataque puede responder, con 1 carta de Defensa por ataque.
- Se puede defender fuera de tu turno y aunque estés Postrado.
- **Escudo**: bloquea el ataque.
- **Esquiva**: anula el daño.
- **Escudo Rebote**: bloquea y redirige el ataque a otro jugador, **incluido el atacante**. El ataque conserva su daño y los rasgos del arma original (Mangual, Garrote). El nuevo objetivo puede defenderse (también con otro Rebote). Para todo lo demás, quien rebota pasa a ser el atacante (Debilucho, Rompe Escudos y Contraataque se miran sobre él). **[revisar]**
- **Contraataque** *(en discusión)*: bloquea y haces un ataque inmediato al atacante con tu arma y tu proximidad. El atacante puede defenderse. Si contraatacas con Hacha, quedas Postrado.

### 5.4 Pérdida directa de PV

- Piedras y Kamikaze quitan PV directo: no son ataques, no se pueden defender e ignoran la armadura.
- Se permiten las cadenas de Kamikaze (dos Kamikaze se activan entre sí). Terminan solas porque los PV se acaban; si caen todos a la vez, es empate.

### 5.5 Objetivo obligado (Fijado)

- **Fijado**: en tu Fase de Ataque, si hay un jugador Fijado, debes atacarlo a él.

## 6. Cartas: mazo de 85 (personalizable desde el Compendio)

### Astucia (8)

| Carta | Copias | Efecto |
|---|---|---|
| Determinación | 3 | Tu siguiente ataque hace +2 de daño. |
| Francotirador | 2 | Tu siguiente ataque lejano inflige el doble de daño. |
| Brincón | 3 | Puedes realizar 2 ataques este turno. |

### Defensa (24)

| Carta | Copias | Efecto |
|---|---|---|
| Escudo | 10 | Bloquea un ataque. No sirve contra Mangual. |
| Esquiva | 8 | Esquiva un ataque: el daño se anula. No es bloqueo. |
| Escudo Rebote | 3 | Bloquea y redirige el ataque a otro jugador (puede ser el atacante). No sirve contra Mangual. |
| Contraataque | 3 | Bloquea y atacas de inmediato al atacante con tu arma. |

### Evento (11)

| Carta | Copias | Efecto |
|---|---|---|
| Desarmado | 2 | El arma de un jugador vuelve al Cofre, le robas 1 carta de su mano y lanzas el Dado de Armas. |
| Trueque o Robo | 2 | Intercambias tu arma con la de otro jugador. Si no tienes, se la robas. Se puede elegir a alguien sin arma. |
| Rotación | 2 | Cada jugador pasa su arma al siguiente jugador en orden de turno. **[revisar]** |
| Reajuste | 1 | Todos los jugadores con más PV que tú quedan desarmados, los demás descartan 1 carta al azar de su mano (tú no descartas) y eliges un arma del Cofre. Única en el mazo. |
| Sin Camiseta | 2 | Destruye todas las armaduras en juego. |
| Decidido | 2 | Elige un arma del Cofre (la pierdes al final del turno) y recupera 1 carta del descarte a tu mano (esa carta no se pierde). |

### Armadura (6)

| Carta | Copias | Efecto |
|---|---|---|
| Armadura de Latón | 3 | +2 PA. |
| Armadura de Acero | 2 | +3 PA. |
| Armadura Mágica | 1 | +5 PA. |

- Solo 1 armadura equipada. Si ya tienes una, no puedes jugar otra hasta que la tuya se destruya.
- La Armadura de Cuero (+1 PA) del documento original queda **fuera** (versión B).

### Misterio (23)

| Carta | Copias | Efecto |
|---|---|---|
| Elixir de Vida | 1 | Si tienes menos de 10 PV, subes a 10. |
| Piedras | 3 | Quita 1 PV a un jugador (pérdida directa). |
| Pócima Curativa | 4 | Cura 4 PV. Puedes pasar de 10. |
| Contagioso | 4 | Pasa todas tus maldiciones a otro jugador. |
| Pócima de Normalidad | 4 | Elige a un jugador: pierde todas sus bendiciones y maldiciones. |
| Regalo del Cielo | 7 | Roba 2 cartas. |

### Maldición (9)

| Carta | Copias | Efecto |
|---|---|---|
| Fijado | 2 | Todos deben incluirte en sus ataques si pueden. |
| Relegado | 3 | Eres lejano para todos. |
| Vecino | 2 | Eres cercano para todos. |
| Debilucho | 2 | Cuando te bloquean un ataque, pierdes 1 PV. |

### Bendición (4)

| Carta | Copias | Efecto |
|---|---|---|
| Super Fuerte | 2 | Tus ataques hacen +1 de daño. |
| Rompe Escudos | 1 | Tus ataques no se pueden bloquear (sí esquivar). |
| Kamikaze | 1 | Cada vez que pierdes PV, todos los demás pierden 1 PV. |

## 7. Maldiciones, bendiciones y estados

- Las **maldiciones** se ponen a cualquier jugador. Las **bendiciones**, solo a ti.
- Un jugador no puede tener dos copias de la misma maldición o bendición.
- Quedan activas hasta que algo las quite (Pócima de Normalidad, Contagioso o la eliminación).
- Relegado y Vecino en el mismo jugador: la nueva reemplaza a la anterior. **[pendiente de confirmar]**
- En pantalla: tus maldiciones a la **izquierda** de tu tablero y tus bendiciones a la **derecha**.
- **Postrado**: pierdes tu próximo turno completo (sí puedes defenderte mientras tanto).

## 8. Eliminación y fin

- Con 0 PV o menos quedas eliminado. Tu arma vuelve al Cofre; tu mano, armadura, maldiciones y bendiciones van al descarte.
- El círculo se cierra y la proximidad se recalcula.
- Gana el último jugador con PV. Si los últimos caen a la vez, empate.

## 9. Pendientes

- Contraataque: en discusión (sección 5.3).
- Relegado y Vecino en el mismo jugador (sección 7).
- Revisar todas las reglas marcadas **[revisar]**.
- Partidas de 2 y 3 jugadores sin lejanos (sección 2).

## Historial

- **v0.1 — 2026-11-27.** Primera versión digital. Versión B del documento, respuestas de Hugo a las dudas y mazo de 66 cartas propuesto por Claude.
- **2026-11-27.** Arco: daño lejano de 3 a 4 (cercano sigue en 1), para que no sea tan débil.
- **v0.2 — 2026-11-27.** Se quita Desarmado (2 copias). No se puede jugar una Armadura si ya tienes una equipada. Regalo del Cielo pasa de 2 a 7 copias. Mazo: 69 cartas.
- **v0.2.1 — 2026-11-27.** Se quita Rotación (1 copia). Mazo: 68 cartas. Se muestra la versión en el menú de inicio y la cantidad de copias por carta en el Compendio.
- **v0.3 — 2026-11-28.** Se eliminan las cartas de Ataque: el ataque pasa a ser una fase del turno (Dado → Robo → Jugar carta → Atacar → Final). Lanzar el dado estando armado hace perder la Fase de Ataque (no robo ni jugar carta). Pócima Curativa cura 4 PV, Arco vuelve a 1/3, Hacha baja a 4/3. Vuelven Desarmado (2), Rotación (1) y Regalo del Cielo (2). Nuevas cartas: Determinación, Francotirador y Brincón (tipo Astucia) y Decidido (Evento). Mazo estándar: 58 cartas, personalizable y guardable desde el Compendio.
- **v0.3.2 — 2026-11-29.** Garrote ahora hace robar 1 carta al golpear y hacer daño (además de ignorar armadura). Hacha vuelve a 5 cercano / 3 lejano. Reajuste ahora también te permite elegir un arma del Cofre. Pócima de Normalidad puede tirarse a cualquier jugador.
- **v0.3.3 — 2026-11-29.** Garrote pasa a 2 cercano / 1 lejano y roba 2 cartas al golpear y hacer daño. Daga pasa a 2 cercano / 3 lejano.
- **v0.3.4 — 2026-11-29.** Garrote baja su robo al golpear y hacer daño de 2 cartas a 1 carta (mantiene 2 cercano / 1 lejano e ignora armadura). Se adopta la configuración de Test 2 (85 cartas) como baraja estándar y se recalculan las estadísticas del Compendio.
- **v0.4.0 — 2026-11-29.** El lanzamiento del Dado de Armas al inicio del turno pasa a ser gratis en todos los turnos (pero sigue siendo opcional): ya no se pierde la Fase de Ataque al lanzar estando armado. Los bots evalúan el valor esperado de lanzar el dado frente a quedarse con su arma actual.
- **v0.4.1 — 2026-11-29.** Garrote deja de ignorar armaduras (conserva 2/1 y robar 1 carta al hacer daño). Desarmado ahora además roba 1 carta aleatoria de la mano del objetivo. Decidido ahora además permite recuperar 1 carta del descarte a tu mano (permanente). Reajuste ahora además hace que todos los jugadores descarten 1 carta aleatoria de su mano.
- **v0.4.2 — 2026-11-29.** Reajuste: quien activa la carta ya no descarta (solo los demás jugadores vivos descartan 1 carta al azar). Las posiciones en la mesa se aleatorizan al inicio de cada partida (local y online). Traducción completa Español / Inglés con botón de cambio, adaptación móvil y nueva animación de tirada de dados.
- **v0.4.3 — 2026-12-02.** Se muestra la fase activa del turno en la parte superior. Las cartas del descarte y sus efectos se pueden consultar desde la pila de la mesa o desde el botón junto a las fases, de la más reciente a la más antigua, en partidas locales y online.
- **v0.4.4 — 2026-12-03.** Online: si a un invitado se le corta la conexión (o recarga la página) vuelve solo a su asiento; mientras tanto lo juega un bot. Se puede entrar a una partida ya empezada: el nuevo jugador toma el asiento de un bot vivo, o espera a la revancha si no queda ninguno. El código de sala de arriba copia el link para invitar.
