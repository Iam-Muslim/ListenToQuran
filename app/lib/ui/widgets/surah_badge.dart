import 'package:flutter/material.dart';

class SurahBadge extends StatelessWidget {
  final int number;
  final bool isActive;
  final bool isPlaying;

  const SurahBadge({
    super.key,
    required this.number,
    this.isActive = false,
    this.isPlaying = false,
  });

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    final label = number.toString().padLeft(2, '0');
    return SizedBox(
      width: 34,
      height: 34,
      child: Center(
        child: isActive && isPlaying
            ? Icon(
                Icons.graphic_eq_rounded,
                size: 18,
                color: scheme.primary,
              )
            : Text(
                label,
                style: TextStyle(
                  fontSize: 13.5,
                  fontWeight: isActive ? FontWeight.w700 : FontWeight.w500,
                  color: isActive
                      ? scheme.primary
                      : scheme.onSurfaceVariant.withValues(alpha: 0.72),
                  fontFeatures: const [FontFeature.tabularFigures()],
                ),
              ),
      ),
    );
  }
}
