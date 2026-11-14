# Remaining production tests (NOT TESTED on topoluma.com as of 14 Nov 2026)

| # | Item | Why not yet | How to test | Who |
|---|---|---|---|---|
| 1 | CAD validation: DXF, IFC, STL, OBJ opened in real software | Needs AutoCAD/ArchiCAD/Revit/Rhino, which are on the owner's PC, not in the test environment. File headers were checked automatically (all 8 formats valid). | Export one site (all formats), open DXF in AutoCAD (check units = m, contour Z), IFC in ArchiCAD/Revit (Link IFC; check position), STL in a slicer (watertight), OBJ in Rhino/Blender (Z-up / Y-up). | Owner, with Claude guiding |
| 2 | Map rendering and interaction | The browser pane was in the background during testing (2 frames/s), so drawing could not be judged. | With the pane visible: pan/zoom map, satellite, 3D view, measure, swipe and side-by-side; note frame rate and any blank tiles. | Claude (pane visible) |
| 3 | Registration | Creating accounts on production needs a real mailbox and credentials, which only the owner may enter. Covered by automated e2e tests on a test database. | Owner signs up with a second address of their own after email is connected; delete the account afterwards. | Owner |
| 4 | Password reset | Production sends no email until Resend is connected. Covered by e2e tests. | After Resend: "Forgot password" for your own address → email arrives → link works once → other sessions end. | Owner |
| 5 | Email verification and email change | Same as 4. Covered by e2e tests (verify, resend, change, cancel). | After Resend: confirm link from the Dashboard banner; change email on the Account page, confirm from the new mailbox. | Owner |
| 6 | Section, plan, sun and analysis exports | Not part of the earlier export run. Covered by unit and e2e tests on the test build. | In a temporary project: export a section (DXF/PDF/SVG/CSV), a plan sheet, insolation sheet and analysis diagrams; delete the project afterwards. | Claude |
