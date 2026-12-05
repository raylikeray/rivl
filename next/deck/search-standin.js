/* Stand-in for the search mock, used in sample mode only (?fx=1).
   The sample data has no South Carolina men's team, and the brief asks for Women and Men side by side.
   This adds that one team by copying the women's team identity. The record and the game line are INVENTED.
   On a phone with a connection the screen should ask RV.team for both programmes instead. */
window.DK_STANDIN = { teams: [
  { copyOf: 'ncaaw/2579', as: { league: 'ncaam', gender: 'Men', leagueLabel: "Men's College" }, record: '6-3', line: 'Tomorrow, 1:00 PM vs Clemson' }
] };
