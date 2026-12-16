"""Operaciones con números hechas igual que en Rust, para obtener los mismos resultados.

- Python 3.12+ suma los float de una lista con un método "compensado" (sum()),
  y Rust los suma uno a uno. Para dar exactamente lo mismo usamos suma().
- round() de Python redondea los .5 al par (2.5 -> 2); Rust los aleja del cero (2.5 -> 3).
"""
import math


def suma(valores) -> float:
    total = 0.0
    for v in valores:
        total += v
    return total


def redondear(x: float) -> float:
    """Redondeo como f64::round de Rust (los .5 se alejan del cero)."""
    if x < 0:
        return -redondear(-x)
    entero = math.floor(x)
    return entero + 1.0 if x - entero >= 0.5 else entero


def es(x: float, decimales: int) -> str:
    """Número con coma decimal: es(1.25, 1) -> '1,3'."""
    return f"{x:.{decimales}f}".replace(".", ",")


def como_rust(x: float) -> str:
    """Escribe un número como el Display de Rust: 6.0 -> '6', 1.5 -> '1.5'."""
    return str(int(x)) if float(x).is_integer() else repr(x)
