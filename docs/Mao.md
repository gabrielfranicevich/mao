# [Mao](https://github.com/gabrielfranicevich/mao)

- cartas españolas sin joker
  - 2 modos:
    - cartas al azar (siempre es 1/48)
    - sin repetición
      - en este modo, si las cartas no alcanzan en algún momento de la partida,
        se agrega un mazo, es decir 48 cartas más
        (esto hace que haya una repetición más de cada carta)
      - las cartas que se van jugando vuelven a estar disponibles,
        solamente no lo están las que cada jugador tiene en la mano
  - se decide cuántas cartas repartir al inicio (por default 5)
- cada jugador puede jugar cualquiera de sus cartas cuando quiera
- penalizaciones:
  - cada jugador puede penalizar a otro con la cantidad de cartas que quiera
    (si el jugador a penalizar acaba de tirar una carta también elige si el jugador
    a penalizar tiene que volver a juntar su carta o no)
  - ambos tienen que estar de acuerdo para la penalización
    (es decir, hay algún tipo de "ok" o "devolver carta de penalización",
    se debe llegar a un acuerdo)
  - si ambos están de acuerdo, al jugador penalizado se le agrega
    a la mano la cantidad de cartas correspondientes del mazo,
    además de la carta que acaba de jugar en caso de que corresponda
- apiadarse:
  - se puede proponer que un jugador con muchas cartas
    devuelva al mazo un porcentaje de sus cartas
    (necesita 100% de aprobación de los jugadores)
- flujo del juego:
  - cada jugador debe ver:
    - el mazo
      - al tocarlo:
        - con la mano vacía, se agrega la cantidad inicial de cartas a la mano
        - con alguna carta en el mazo, se agrega una carta a la mano
    - el montón central
      - en el display es la última carta tirada por algún jugador
        - si se devuelve una carta a un jugador entonces es la anterior
      - funciona como una pila del juego
      - al tocarlo se muestra el historial
    - la mano propia
      - con todas las cartas que el jugador tiene a disposición
    - los otros jugadores
      - con el tamaño de sus manos
      - al hacerles click aparece la opción de penalizar y la de apiadarse
    1. empieza con una carta del mazo en la mesa, iniciando el montón central
    2. los jugadores van tirando las cartas de sus manos y juntando cartas del mazo,
        - las que tiran se apilan en el montón central, así como en el uno
        - las que juntan se agregan a sus manos
    3. en esto se puede dar la circunstancia en que haya que penalizar a uno,
        - se elige con cuántas cartas se ha de penalizar,
        y si además el jugador penalizado tiene que juntar la última carta del
        montón central (solamente si fue tirada por él)
        - al ser penalizado, en la pantalla debe aparecer que fuiste penalizado
          y si lo aceptás o no
        - el juego no puede continuar si hay una penalización
          para la que se debe juntar la carta tirada en proceso
    4. si alguien quiere apiadarse de un jugador
        - a todos les aparece
          "tal jugador quiere apiadarse de tal otro A favor / En contra",
          no bloquea el juego, puede aparecer en una esquina
          en el momento en que uno vota en contra termina,
          si todos votan a favor se le quitan las cartas al favorecido
- flujo del programa:
  1. al entrar a la página te pide tu nombre
  2. aparece crear partida/unirse a partida,
     para unirse a partida hay 3 opciones:
      - tocar unirse a partida lista todas las partidas sin iniciar
      - agregar un código de partida y después
        tocar unirse a partida lleva directamente a un juego
        en la dirección /códigodepartida especifico para cada partida
      - copiar un link de partida (pide un nombre y te agrega a la partida)
  3. al entrar a una sala:
      - aparece un botón para salir de la partida
      - de ser el anfitrion:
        - aparecen botónes para echar jugadores
        - aparece un botón para iniciar la partida
        - tocar el botón para salir de la partida le da el anfitrionato
          al primero que se unió
  4. iniciar la partida lleva al flujo de juego, hay un botón para salir de la partida
