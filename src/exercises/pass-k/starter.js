/**
 * pass@k y pass^k a partir de n ensayos de una tarea, de los que c salieron bien.
 *
 * pass@k = 1 − C(n − c, k) / C(n, k)   (al menos uno de k intentos sale bien)
 * pass^k = C(c, k) / C(n, k)           (los k intentos salen bien)
 *
 * Esta primera versión copia las fórmulas tal cual. Funciona con n pequeño,
 * pero los tests te dirán dónde se rompe.
 *
 * @param {number} n Ensayos de la tarea.
 * @param {number} c Ensayos que salieron bien.
 * @param {number} k Intentos que se consideran.
 * @returns {{ passAtK: number, passHatK: number }}
 */
function passK(n, c, k) {
  return {
    passAtK: 1 - comb(n - c, k) / comb(n, k),
    passHatK: comb(c, k) / comb(n, k),
  }
}

function comb(a, b) {
  return factorial(a) / (factorial(b) * factorial(a - b))
}

function factorial(x) {
  let result = 1
  for (let i = 2; i <= x; i += 1) {
    result *= i
  }
  return result
}
