import 'package:flutter/material.dart';
import 'package:flutter/rendering.dart';
import '../../core/models.dart';
import '../../core/search_utils.dart';
import 'pill_search_field.dart';

/// Single reusable searchable reciter list shared across every reciter dialog
/// (Switch Reciter, By-Surah Reciter Picker, and Playlist Add-Surah Reciter Picker).
class ReciterSearchList extends StatefulWidget {
  final List<Reciter> reciters;
  final List<String> favoriteSlugs;
  final bool isAr;
  final EdgeInsetsGeometry searchPadding;
  final EdgeInsetsGeometry listPadding;
  final double itemSpacing;
  final bool showDividerBetweenItems;
  final Widget Function(BuildContext context, Reciter reciter, bool isFavorite) itemBuilder;

  const ReciterSearchList({
    super.key,
    required this.reciters,
    required this.favoriteSlugs,
    required this.isAr,
    required this.itemBuilder,
    this.searchPadding = EdgeInsets.zero,
    this.listPadding = const EdgeInsets.symmetric(vertical: 8),
    this.itemSpacing = 0,
    this.showDividerBetweenItems = false,
  });

  @override
  State<ReciterSearchList> createState() => _ReciterSearchListState();
}

class _ReciterSearchListState extends State<ReciterSearchList> {
  String _query = '';

  @override
  Widget build(BuildContext context) {
    final favSet = widget.favoriteSlugs.toSet();
    final ordered = SearchUtils.sortRecitersByFavorite(
      widget.reciters.where(
        (r) => SearchUtils.matchesReciter(query: _query, reciter: r),
      ),
      widget.favoriteSlugs,
    );

    return Column(
      mainAxisSize: MainAxisSize.min,
      children: [
        Padding(
          padding: widget.searchPadding,
          child: PillSearchField(
            hintText: widget.isAr ? 'ابحث عن قارئ...' : 'Search reciters...',
            onChanged: (v) => setState(() => _query = v),
          ),
        ),
        if (widget.showDividerBetweenItems) const Divider(height: 1),
        if (ordered.isEmpty)
          Padding(
            padding: const EdgeInsets.all(28),
            child: Text(
              widget.isAr ? 'لا توجد نتائج' : 'No reciters found',
              style: Theme.of(context).textTheme.bodySmall,
            ),
          )
        else
          Flexible(
            child: ListView.builder(
              scrollCacheExtent: const ScrollCacheExtent.pixels(400),
              addAutomaticKeepAlives: false,
              keyboardDismissBehavior: ScrollViewKeyboardDismissBehavior.onDrag,
              padding: widget.listPadding,
              itemCount: ordered.length,
              itemBuilder: (ctx, i) {
                final r = ordered[i];
                final child = widget.itemBuilder(ctx, r, favSet.contains(r.slug));
                if (widget.showDividerBetweenItems && i < ordered.length - 1) {
                  return Column(
                    mainAxisSize: MainAxisSize.min,
                    children: [child, const Divider(height: 1)],
                  );
                }
                if (widget.itemSpacing > 0 && i < ordered.length - 1) {
                  return Padding(
                    padding: EdgeInsets.only(bottom: widget.itemSpacing),
                    child: child,
                  );
                }
                return child;
              },
            ),
          ),
      ],
    );
  }
}
