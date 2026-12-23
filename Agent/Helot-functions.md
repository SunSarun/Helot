# Helot function reference

23 December 2026 · [Page guide](Helot-pages.md) · [Interactive reference](Helot-guide.html)

This index covers named functions, methods and assigned handlers in the working tree. Repeated names such as `test` and `value` belong to different filters or exported columns. Follow the linked line number to see the implementation. Inline anonymous callbacks, third-party libraries and generated bundles are outside the index. Test entries describe intended checks, not results.

[Interface](#interface) · [Backend](#backend) · [Operations](#operations) · [Tests](#tests)

## Interface

### ui/src/App.jsx

- [`page` · L16](../ui/src/App.jsx#L16) Register a lazy screen for one or both workspaces.
- [`usePreloadedPages` · L51](../ui/src/App.jsx#L51) Fetch other screens when the browser is idle.
- [`pageQuery` · L70](../ui/src/App.jsx#L70) Separate page-resetting URL parameters from local controls.
- [`usePageKey` · L77](../ui/src/App.jsx#L77) Decide when navigation should remount a screen.
- [`Workspace` · L89](../ui/src/App.jsx#L89) Load the session and route staff and portal users to the correct layout.
- [`Access` · L119](../ui/src/App.jsx#L119) Check one route permission and show a denial when missing.
- [`App` · L131](../ui/src/App.jsx#L131) Define the public, staff and portal routes and offline fallback.

### ui/src/components/billing/DocumentActions.jsx

- [`Action` · L10](../ui/src/components/billing/DocumentActions.jsx#L10) Render one document command.
- [`ShareLinkButton` · L25](../ui/src/components/billing/DocumentActions.jsx#L25) Open the sharing controls for one record.
- [`DocumentActions` · L36](../ui/src/components/billing/DocumentActions.jsx#L36) Show available invoice or receipt tools.
- [`StaffDocumentActions` · L49](../ui/src/components/billing/DocumentActions.jsx#L49) Expose staff billing document commands.

### ui/src/components/billing/DocumentTools.jsx

- [`LinksDialog` · L14](../ui/src/components/billing/DocumentTools.jsx#L14) Group selected document links by company.
- [`create` · L25](../ui/src/components/billing/DocumentTools.jsx#L25) Create or reuse links for each selected record.
- [`copy` · L47](../ui/src/components/billing/DocumentTools.jsx#L47) Copy grouped links as one message.
- [`DocumentTools` · L81](../ui/src/components/billing/DocumentTools.jsx#L81) Offer batch PDF and sharing commands.

### ui/src/components/billing/PdfDialog.jsx

- [`PdfDialog` · L17](../ui/src/components/billing/PdfDialog.jsx#L17) Review the selected PDFs and optional signature.
- [`download` · L29](../ui/src/components/billing/PdfDialog.jsx#L29) Submit document choices and save the PDF response.

### ui/src/components/billing/ShareLinkDialog.jsx

- [`ShareLinkDialog` · L27](../ui/src/components/billing/ShareLinkDialog.jsx#L27) Show the current link, expiry and sharing choices.
- [`send` · L49](../ui/src/components/billing/ShareLinkDialog.jsx#L49) Send the requested link operation to the API.
- [`copy` · L67](../ui/src/components/billing/ShareLinkDialog.jsx#L67) Copy the document URL.
- [`share` · L71](../ui/src/components/billing/ShareLinkDialog.jsx#L71) Share the URL through the browser.

### ui/src/components/billing/SignatureField.jsx

- [`SignaturePad` · L13](../ui/src/components/billing/SignatureField.jsx#L13) Capture a handwritten signature on a canvas.
- [`at` · L16](../ui/src/components/billing/SignatureField.jsx#L16) Convert pointer position into canvas coordinates.
- [`draw` · L20](../ui/src/components/billing/SignatureField.jsx#L20) Paint the current stroke.
- [`start` · L34](../ui/src/components/billing/SignatureField.jsx#L34) Begin tracking a stroke.
- [`end` · L40](../ui/src/components/billing/SignatureField.jsx#L40) Finish drawing and return the signature.
- [`SignatureField` · L52](../ui/src/components/billing/SignatureField.jsx#L52) Choose a saved, drawn or uploaded signature.
- [`set` · L63](../ui/src/components/billing/SignatureField.jsx#L63) Apply a signature image.
- [`clear` · L78](../ui/src/components/billing/SignatureField.jsx#L78) Reset the drawing or chosen signature.
- [`pick` · L84](../ui/src/components/billing/SignatureField.jsx#L84) Read the selected signature image.
- [`forget` · L97](../ui/src/components/billing/SignatureField.jsx#L97) Remove the previously saved signature.

### ui/src/components/chat/ChatImage.jsx

- [`ChatImage` · L9](../ui/src/components/chat/ChatImage.jsx#L9) Load a conversation image with preview controls.

### ui/src/components/chat/MessageEditor.jsx

- [`shortcut` · L9](../ui/src/components/chat/MessageEditor.jsx#L9) Interpret formatting shortcuts.
- [`escapeHtml` · L25](../ui/src/components/chat/MessageEditor.jsx#L25) Escape text for editor HTML.
- [`closestInEditor` · L29](../ui/src/components/chat/MessageEditor.jsx#L29) Find a matching ancestor within the editable area.
- [`command` · L35](../ui/src/components/chat/MessageEditor.jsx#L35) Run an editing command.
- [`ToolButton` · L40](../ui/src/components/chat/MessageEditor.jsx#L40) Render a toolbar control.
- [`unwrapQuote` · L58](../ui/src/components/chat/MessageEditor.jsx#L58) Remove quote markup.
- [`liftLine` · L77](../ui/src/components/chat/MessageEditor.jsx#L77) Move a line out of its wrapping block.
- [`MessageEditor` · L92](../ui/src/components/chat/MessageEditor.jsx#L92) Edit rich messages and preserve selection.
- [`emit` · L106](../ui/src/components/chat/MessageEditor.jsx#L106) Notify the composer of changed content.
- [`refreshState` · L114](../ui/src/components/chat/MessageEditor.jsx#L114) Update formatting indicators.
- [`focus` · L145](../ui/src/components/chat/MessageEditor.jsx#L145) Restore focus to the editor.
- [`setContent` · L155](../ui/src/components/chat/MessageEditor.jsx#L155) Replace the editable content.
- [`focusEditor` · L163](../ui/src/components/chat/MessageEditor.jsx#L163) Focus the text area.
- [`apply` · L175](../ui/src/components/chat/MessageEditor.jsx#L175) Apply a chosen format.
- [`toggleCode` · L194](../ui/src/components/chat/MessageEditor.jsx#L194) Toggle code formatting.
- [`clearFormatting` · L210](../ui/src/components/chat/MessageEditor.jsx#L210) Strip formatting from the selection.
- [`openLink` · L224](../ui/src/components/chat/MessageEditor.jsx#L224) Start editing a hyperlink.
- [`closeLink` · L236](../ui/src/components/chat/MessageEditor.jsx#L236) Dismiss the hyperlink editor.
- [`saveLink` · L242](../ui/src/components/chat/MessageEditor.jsx#L242) Validate and insert the link.
- [`removeLink` · L261](../ui/src/components/chat/MessageEditor.jsx#L261) Remove the selected link.
- [`leaveEmptyQuote` · L271](../ui/src/components/chat/MessageEditor.jsx#L271) Exit a blank quotation.
- [`onToolbarKeyDown` · L285](../ui/src/components/chat/MessageEditor.jsx#L285) Navigate toolbar buttons by keyboard.
- [`onKeyDown` · L295](../ui/src/components/chat/MessageEditor.jsx#L295) Handle composing and sending shortcuts.
- [`onPaste` · L312](../ui/src/components/chat/MessageEditor.jsx#L312) Normalize pasted content.

### ui/src/components/chat/RichText.jsx

- [`Inline` · L4](../ui/src/components/chat/RichText.jsx#L4) Render inline message formatting.
- [`Blocks` · L20](../ui/src/components/chat/RichText.jsx#L20) Render paragraphs, quotes and lists.
- [`RichText` · L36](../ui/src/components/chat/RichText.jsx#L36) Display a formatted message.
- [`blocks` · L37](../ui/src/components/chat/RichText.jsx#L37) Build the message block tree.

### ui/src/components/consultations/ConsultationUpdate.jsx

- [`ConsultationUpdate` · L25](../ui/src/components/consultations/ConsultationUpdate.jsx#L25) Edit the proposed consultation notification.
- [`copy` · L49](../ui/src/components/consultations/ConsultationUpdate.jsx#L49) Copy the prepared message.
- [`copyTelegramLink` · L58](../ui/src/components/consultations/ConsultationUpdate.jsx#L58) Copy the bot enrollment link.
- [`checkStatus` · L69](../ui/src/components/consultations/ConsultationUpdate.jsx#L69) Look up a previous send attempt.
- [`SentUpdates` · L164](../ui/src/components/consultations/ConsultationUpdate.jsx#L164) Show delivery history and sender details.

### ui/src/components/dashboard/DashboardParts.jsx

- [`DashboardHeader` · L20](../ui/src/components/dashboard/DashboardParts.jsx#L20) Show the workspace greeting and shortcuts.
- [`StatTiles` · L36](../ui/src/components/dashboard/DashboardParts.jsx#L36) Render linked metric tiles.
- [`Panel` · L59](../ui/src/components/dashboard/DashboardParts.jsx#L59) Lay out a dashboard section.
- [`PanelLink` · L74](../ui/src/components/dashboard/DashboardParts.jsx#L74) Open a related screen.
- [`TodoPanel` · L79](../ui/src/components/dashboard/DashboardParts.jsx#L79) Group and filter work needing attention.
- [`AgendaPanel` · L147](../ui/src/components/dashboard/DashboardParts.jsx#L147) Group upcoming entries by date.
- [`dayName` · L155](../ui/src/components/dashboard/DashboardParts.jsx#L155) Label dates such as today or tomorrow.

### ui/src/components/files/BillingFile.jsx

- [`BillingFileMeta` · L18](../ui/src/components/files/BillingFile.jsx#L18) Describe a saved invoice or receipt.
- [`BillingFileChips` · L29](../ui/src/components/files/BillingFile.jsx#L29) Show billing file status labels.
- [`day` · L31](../ui/src/components/files/BillingFile.jsx#L31) Format a billing date.
- [`BillingFileActions` · L54](../ui/src/components/files/BillingFile.jsx#L54) Provide actions on a saved billing document.
- [`close` · L60](../ui/src/components/files/BillingFile.jsx#L60) Close the active file action.
- [`copy` · L62](../ui/src/components/files/BillingFile.jsx#L62) Copy its shared URL.

### ui/src/components/files/FileBrowser.jsx

- [`placeIcon` · L25](../ui/src/components/files/FileBrowser.jsx#L25) Choose the location icon.
- [`fileUrl` · L28](../ui/src/components/files/FileBrowser.jsx#L28) Build a file access URL.
- [`isClientPlace` · L29](../ui/src/components/files/FileBrowser.jsx#L29) Detect a company folder.
- [`When` · L31](../ui/src/components/files/FileBrowser.jsx#L31) Display file dates.
- [`NameDialog` · L38](../ui/src/components/files/FileBrowser.jsx#L38) Ask for a folder or file name.
- [`submit` · L44](../ui/src/components/files/FileBrowser.jsx#L44) Validate and save the name.
- [`selectName` · L58](../ui/src/components/files/FileBrowser.jsx#L58) Select editable filename text.
- [`ImagePreview` · L79](../ui/src/components/files/FileBrowser.jsx#L79) Preview an image.
- [`Places` · L116](../ui/src/components/files/FileBrowser.jsx#L116) Navigate storage locations.
- [`ShareChips` · L161](../ui/src/components/files/FileBrowser.jsx#L161) Display sharing recipients.
- [`FileBrowser` · L179](../ui/src/components/files/FileBrowser.jsx#L179) Load and manage a folder and its contents.
- [`fail` · L195](../ui/src/components/files/FileBrowser.jsx#L195) Report file errors.
- [`uploadFiles` · L201](../ui/src/components/files/FileBrowser.jsx#L201) Upload a batch with progress.
- [`remove` · L224](../ui/src/components/files/FileBrowser.jsx#L224) Remove a permitted item.
- [`previewable` · L236](../ui/src/components/files/FileBrowser.jsx#L236) Check whether an image can be previewed.
- [`open` · L237](../ui/src/components/files/FileBrowser.jsx#L237) Enter a folder or open a file.
- [`nameOf` · L244](../ui/src/components/files/FileBrowser.jsx#L244) Translate system folder names.

### ui/src/components/files/ShareDialog.jsx

- [`key` · L10](../ui/src/components/files/ShareDialog.jsx#L10) Identify a sharing target.
- [`ShareDialog` · L14](../ui/src/components/files/ShareDialog.jsx#L14) Edit who can access an item.
- [`add` · L54](../ui/src/components/files/ShareDialog.jsx#L54) Add a sharing recipient.
- [`save` · L60](../ui/src/components/files/ShareDialog.jsx#L60) Persist the complete sharing list.

### ui/src/components/layout/AuthPreferences.jsx

- [`AuthPreferences` · L10](../ui/src/components/layout/AuthPreferences.jsx#L10) Show language and theme before sign-in.
- [`pickLanguage` · L14](../ui/src/components/layout/AuthPreferences.jsx#L14) Apply a sign-in language.
- [`toggleTheme` · L23](../ui/src/components/layout/AuthPreferences.jsx#L23) Change the sign-in color mode.

### ui/src/components/layout/ConnectionNotice.jsx

- [`ConnectionNotice` · L11](../ui/src/components/layout/ConnectionNotice.jsx#L11) Surface connection trouble in the workspace.
- [`Notice` · L17](../ui/src/components/layout/ConnectionNotice.jsx#L17) Display the connection message and controls.

### ui/src/components/layout/PortalLayout.jsx

- [`PortalNavigation` · L32](../ui/src/components/layout/PortalLayout.jsx#L32) Render client portal destinations.
- [`PortalLayout` · L55](../ui/src/components/layout/PortalLayout.jsx#L55) Compose portal navigation and user controls.
- [`closeOutside` · L67](../ui/src/components/layout/PortalLayout.jsx#L67) Close a menu after an outside click.
- [`closeOnEscape` · L68](../ui/src/components/layout/PortalLayout.jsx#L68) Dismiss navigation with Escape.
- [`closeDrawer` · L89](../ui/src/components/layout/PortalLayout.jsx#L89) Hide the mobile drawer.

### ui/src/components/layout/QuickPreferences.jsx

- [`QuickPreferences` · L7](../ui/src/components/layout/QuickPreferences.jsx#L7) Offer language and appearance shortcuts.
- [`toggleTheme` · L12](../ui/src/components/layout/QuickPreferences.jsx#L12) Switch the account theme.

### ui/src/components/layout/TelegramTabBar.jsx

- [`TelegramTabBar` · L8](../ui/src/components/layout/TelegramTabBar.jsx#L8) Render navigation in the Telegram Mini App.

### ui/src/components/layout/WorkspaceLayout.jsx

- [`Sidebar` · L39](../ui/src/components/layout/WorkspaceLayout.jsx#L39) Render staff navigation for permitted destinations.
- [`renderLink` · L41](../ui/src/components/layout/WorkspaceLayout.jsx#L41) Draw one navigation link.
- [`recordLink` · L71](../ui/src/components/layout/WorkspaceLayout.jsx#L71) Build a deep link to a record.
- [`result` · L78](../ui/src/components/layout/WorkspaceLayout.jsx#L78) Construct a search result.
- [`WorkspaceLayout` · L80](../ui/src/components/layout/WorkspaceLayout.jsx#L80) Compose staff navigation, search and reminders.
- [`closeOutside` · L106](../ui/src/components/layout/WorkspaceLayout.jsx#L106) Dismiss popovers on outside clicks.
- [`closeOnEscape` · L109](../ui/src/components/layout/WorkspaceLayout.jsx#L109) Handle Escape for menus.
- [`closeDrawer` · L132](../ui/src/components/layout/WorkspaceLayout.jsx#L132) Close mobile navigation.
- [`openResult` · L167](../ui/src/components/layout/WorkspaceLayout.jsx#L167) Navigate to the chosen search result.
- [`listResult` · L173](../ui/src/components/layout/WorkspaceLayout.jsx#L173) Present a matching record.

### ui/src/components/modals/BillingModals.jsx

- [`vatCents` · L20](../ui/src/components/modals/BillingModals.jsx#L20) Calculate optional VAT in cents.
- [`Totals` · L22](../ui/src/components/modals/BillingModals.jsx#L22) Show subtotal, VAT and total.
- [`CreateBillModal` · L36](../ui/src/components/modals/BillingModals.jsx#L36) Combine completed services and extras into a bill.
- [`amountOf` · L49](../ui/src/components/modals/BillingModals.jsx#L49) Read a selected service amount.
- [`toggle` · L60](../ui/src/components/modals/BillingModals.jsx#L60) Include or exclude a line.
- [`setExtra` · L65](../ui/src/components/modals/BillingModals.jsx#L65) Edit an additional charge.
- [`submit` · L67](../ui/src/components/modals/BillingModals.jsx#L67) Submit the bill.
- [`PaymentForm` · L172](../ui/src/components/modals/BillingModals.jsx#L172) Collect payment amount, date and method.
- [`submit` · L183](../ui/src/components/modals/BillingModals.jsx#L183) Validate and record the payment.
- [`BilledTo` · L241](../ui/src/components/modals/BillingModals.jsx#L241) Show invoice recipient information.
- [`CombinedPaymentNote` · L258](../ui/src/components/modals/BillingModals.jsx#L258) Explain payments spanning invoices.
- [`RecordPaymentModal` · L275](../ui/src/components/modals/BillingModals.jsx#L275) Review one invoice and its payments.
- [`CombinedPaymentModal` · L350](../ui/src/components/modals/BillingModals.jsx#L350) Choose invoices for a combined client payment.
- [`toggle` · L358](../ui/src/components/modals/BillingModals.jsx#L358) Include or exclude an invoice.
- [`cents` · L363](../ui/src/components/modals/BillingModals.jsx#L363) Convert an amount to cents.

### ui/src/components/modals/CrmModals.jsx

- [`ClientFormModal` · L18](../ui/src/components/modals/CrmModals.jsx#L18) Collect client details and initial service.
- [`handleSubmit` · L43](../ui/src/components/modals/CrmModals.jsx#L43) Create or edit the company.
- [`ServiceTypeModal` · L238](../ui/src/components/modals/CrmModals.jsx#L238) Edit a service catalog definition.
- [`submit` · L244](../ui/src/components/modals/CrmModals.jsx#L244) Save the catalog entry.
- [`OwnerPicker` · L290](../ui/src/components/modals/CrmModals.jsx#L290) Choose one or more responsible agents.
- [`AddServiceModal` · L319](../ui/src/components/modals/CrmModals.jsx#L319) Create or revise a client engagement.
- [`handleSubmit` · L339](../ui/src/components/modals/CrmModals.jsx#L339) Save engagement details.
- [`UploadDocumentModal` · L465](../ui/src/components/modals/CrmModals.jsx#L465) Add a checklist item or attachment.
- [`handleFileChange` · L481](../ui/src/components/modals/CrmModals.jsx#L481) Capture a chosen file.
- [`handleSubmit` · L490](../ui/src/components/modals/CrmModals.jsx#L490) Submit the item and optional file.
- [`CreateTaskModal` · L601](../ui/src/components/modals/CrmModals.jsx#L601) Prepare a task and assignment.
- [`handleSubmit` · L618](../ui/src/components/modals/CrmModals.jsx#L618) Save the task.
- [`LogInteractionModal` · L745](../ui/src/components/modals/CrmModals.jsx#L745) Record discussion notes and follow-up.
- [`handleSubmit` · L762](../ui/src/components/modals/CrmModals.jsx#L762) Save the interaction.
- [`MemberModal` · L895](../ui/src/components/modals/CrmModals.jsx#L895) Manage a member or invitation.
- [`setInvitation` · L915](../ui/src/components/modals/CrmModals.jsx#L915) Show invitation details.
- [`submit` · L918](../ui/src/components/modals/CrmModals.jsx#L918) Invite or update the member.
- [`CrmModals` · L1038](../ui/src/components/modals/CrmModals.jsx#L1038) Choose the modal for the active workspace command.

### ui/src/components/transfer/ExportDialog.jsx

- [`identify` · L25](../ui/src/components/transfer/ExportDialog.jsx#L25) Identify a record for export.
- [`Choices` · L28](../ui/src/components/transfer/ExportDialog.jsx#L28) Show selection totals and shortcuts.
- [`ExportDialog` · L41](../ui/src/components/transfer/ExportDialog.jsx#L41) Choose export format, columns and records.
- [`rows` · L57](../ui/src/components/transfer/ExportDialog.jsx#L57) Prepare selectable records.
- [`date` · L58](../ui/src/components/transfer/ExportDialog.jsx#L58) Format an export date.
- [`change` · L91](../ui/src/components/transfer/ExportDialog.jsx#L91) Apply an export choice.
- [`toggle` · L95](../ui/src/components/transfer/ExportDialog.jsx#L95) Toggle a selection.
- [`setRows` · L101](../ui/src/components/transfer/ExportDialog.jsx#L101) Replace the record selection.
- [`toggleColumn` · L106](../ui/src/components/transfer/ExportDialog.jsx#L106) Toggle one column.
- [`setSheetColumns` · L112](../ui/src/components/transfer/ExportDialog.jsx#L112) Set columns for a sheet.
- [`download` · L117](../ui/src/components/transfer/ExportDialog.jsx#L117) Produce and download the export.

### ui/src/components/transfer/ImportDialog.jsx

- [`ImportDialog` · L22](../ui/src/components/transfer/ImportDialog.jsx#L22) Read a spreadsheet, map columns and preview additions.
- [`failed` · L36](../ui/src/components/transfer/ImportDialog.jsx#L36) Report an unsuccessful import.
- [`check` · L42](../ui/src/components/transfer/ImportDialog.jsx#L42) Validate proposed rows with the API.
- [`save` · L77](../ui/src/components/transfer/ImportDialog.jsx#L77) Commit validated additions.
- [`template` · L92](../ui/src/components/transfer/ImportDialog.jsx#L92) Download an example spreadsheet.

### ui/src/components/transfer/TransferMenu.jsx

- [`TransferMenu` · L15](../ui/src/components/transfer/TransferMenu.jsx#L15) List available import and export commands.
- [`close` · L24](../ui/src/components/transfer/TransferMenu.jsx#L24) Dismiss the transfer menu.
- [`rowsLabel` · L38](../ui/src/components/transfer/TransferMenu.jsx#L38) Format the number of rows.
- [`close` · L73](../ui/src/components/transfer/TransferMenu.jsx#L73) Dismiss and optionally restore focus.
- [`choose` · L79](../ui/src/components/transfer/TransferMenu.jsx#L79) Open the chosen operation.
- [`onMenuKey` · L84](../ui/src/components/transfer/TransferMenu.jsx#L84) Navigate the command list by keyboard.

### ui/src/components/ui/DataCharts.jsx

- [`countScale` · L4](../ui/src/components/ui/DataCharts.jsx#L4) Calculate a readable chart scale.
- [`ChartLegend` · L12](../ui/src/components/ui/DataCharts.jsx#L12) Explain series colors.
- [`TimeCountChart` · L26](../ui/src/components/ui/DataCharts.jsx#L26) Plot additions over time and expose the data table.
- [`periodLabel` · L32](../ui/src/components/ui/DataCharts.jsx#L32) Format a month or year caption.
- [`CountRows` · L91](../ui/src/components/ui/DataCharts.jsx#L91) Compare category totals and segments.
- [`CollectionChart` · L124](../ui/src/components/ui/DataCharts.jsx#L124) Show collected and outstanding amounts.

### ui/src/components/ui/DeleteAction.jsx

- [`DeleteAction` · L13](../ui/src/components/ui/DeleteAction.jsx#L13) Confirm a soft deletion.
- [`setConfirming` · L18](../ui/src/components/ui/DeleteAction.jsx#L18) Toggle confirmation mode.
- [`confirm` · L23](../ui/src/components/ui/DeleteAction.jsx#L23) Execute deletion and present any error.

### ui/src/components/ui/FilterBar.jsx

- [`Filter` · L8](../ui/src/components/ui/FilterBar.jsx#L8) Render an individual filter.
- [`ClearFilters` · L27](../ui/src/components/ui/FilterBar.jsx#L27) Clear the current filter choices.
- [`MainFilters` · L36](../ui/src/components/ui/FilterBar.jsx#L36) Display primary filters.
- [`FilterBar` · L49](../ui/src/components/ui/FilterBar.jsx#L49) Coordinate search, filter menus and result counts.

### ui/src/components/ui/InvoiceDue.jsx

- [`InvoiceDue` · L5](../ui/src/components/ui/InvoiceDue.jsx#L5) Show a due date and overdue state.

### ui/src/components/ui/InvoiceServices.jsx

- [`InvoiceServices` · L7](../ui/src/components/ui/InvoiceServices.jsx#L7) Display invoice lines and their balances.
- [`PaymentAllocationPreview` · L33](../ui/src/components/ui/InvoiceServices.jsx#L33) Preview how a new payment will be applied.
- [`PaymentAllocations` · L46](../ui/src/components/ui/InvoiceServices.jsx#L46) Show how a recorded payment was distributed.

### ui/src/components/ui/LogoPicker.jsx

- [`LogoPicker` · L6](../ui/src/components/ui/LogoPicker.jsx#L6) Preview or change a company logo.
- [`pick` · L9](../ui/src/components/ui/LogoPicker.jsx#L9) Read a chosen image.

### ui/src/components/ui/PrimaryContactPicker.jsx

- [`PrimaryContactPicker` · L7](../ui/src/components/ui/PrimaryContactPicker.jsx#L7) Choose an eligible company contact or account.
- [`submit` · L15](../ui/src/components/ui/PrimaryContactPicker.jsx#L15) Submit the primary person change.

### ui/src/components/ui/Primitives.jsx

- [`StatusBadge` · L57](../ui/src/components/ui/Primitives.jsx#L57) Show a colored status label.
- [`StatusSelect` · L76](../ui/src/components/ui/Primitives.jsx#L76) Choose a status.
- [`StatusChoice` · L90](../ui/src/components/ui/Primitives.jsx#L90) Display an individual status option.
- [`KpiCard` · L103](../ui/src/components/ui/Primitives.jsx#L103) Summarize one metric.
- [`AvatarMonogram` · L139](../ui/src/components/ui/Primitives.jsx#L139) Show a photo or initials.
- [`PersonChip` · L165](../ui/src/components/ui/Primitives.jsx#L165) Present a person and avatar.
- [`SearchInput` · L174](../ui/src/components/ui/Primitives.jsx#L174) Control searchable text and the clear button.
- [`change` · L181](../ui/src/components/ui/Primitives.jsx#L181) Forward text edits.
- [`clear` · L184](../ui/src/components/ui/Primitives.jsx#L184) Empty the search and restore focus.
- [`FilterSelect` · L211](../ui/src/components/ui/Primitives.jsx#L211) Choose a filter value.
- [`PageHeader` · L233](../ui/src/components/ui/Primitives.jsx#L233) Arrange the page title and actions.
- [`KpiRow` · L246](../ui/src/components/ui/Primitives.jsx#L246) Align metric cards.
- [`Card` · L252](../ui/src/components/ui/Primitives.jsx#L252) Group related content.
- [`CardHeader` · L261](../ui/src/components/ui/Primitives.jsx#L261) Render a section title.
- [`Toolbar` · L278](../ui/src/components/ui/Primitives.jsx#L278) Arrange controls above a list.
- [`SegmentedTabs` · L288](../ui/src/components/ui/Primitives.jsx#L288) Switch related views.
- [`EmptyState` · L303](../ui/src/components/ui/Primitives.jsx#L303) Explain why a list is empty.
- [`Pagination` · L311](../ui/src/components/ui/Primitives.jsx#L311) Move between result pages.
- [`Modal` · L339](../ui/src/components/ui/Primitives.jsx#L339) Display a focus-managed dialog.
- [`handleKeyDown` · L374](../ui/src/components/ui/Primitives.jsx#L374) Keep keyboard focus in the dialog and handle Escape.
- [`useSubmitLock` · L430](../ui/src/components/ui/Primitives.jsx#L430) Prevent duplicate submissions.
- [`PrimaryButton` · L436](../ui/src/components/ui/Primitives.jsx#L436) Style the primary action.
- [`SecondaryButton` · L451](../ui/src/components/ui/Primitives.jsx#L451) Style an alternative action.

### ui/src/components/ui/RowMenu.jsx

- [`RowMenu` · L9](../ui/src/components/ui/RowMenu.jsx#L9) Show contextual actions for a record.
- [`close` · L14](../ui/src/components/ui/RowMenu.jsx#L14) Dismiss the action menu.
- [`onKey` · L15](../ui/src/components/ui/RowMenu.jsx#L15) Support keyboard navigation.

### ui/src/components/ui/SelectableList.jsx

- [`byId` · L9](../ui/src/components/ui/SelectableList.jsx#L9) Read a record key.
- [`stop` · L12](../ui/src/components/ui/SelectableList.jsx#L12) Keep checkbox events from opening the row.
- [`RowCheck` · L16](../ui/src/components/ui/SelectableList.jsx#L16) Toggle one record without navigating.
- [`SelectAllCheck` · L29](../ui/src/components/ui/SelectableList.jsx#L29) Select all matching rows across pages.
- [`SelectableList` · L45](../ui/src/components/ui/SelectableList.jsx#L45) Enable selection only for eligible lists.
- [`Selectable` · L49](../ui/src/components/ui/SelectableList.jsx#L49) Keep selected records, actions and confirmations together.
- [`claim` · L58](../ui/src/components/ui/SelectableList.jsx#L58) Register an existing header checkbox.
- [`setAll` · L68](../ui/src/components/ui/SelectableList.jsx#L68) Select or clear the filtered result.
- [`toggle` · L70](../ui/src/components/ui/SelectableList.jsx#L70) Invert a single row selection.
- [`apply` · L91](../ui/src/components/ui/SelectableList.jsx#L91) Run confirmed changes and retain failed items.
- [`copy` · L122](../ui/src/components/ui/SelectableList.jsx#L122) Copy descriptions of selected records.
- [`exportSummary` · L132](../ui/src/components/ui/SelectableList.jsx#L132) Download selected summaries as CSV.

### ui/src/components/ui/ServiceProgress.jsx

- [`ProgressSummary` · L11](../ui/src/components/ui/ServiceProgress.jsx#L11) Show the percentage completed.
- [`StageForm` · L30](../ui/src/components/ui/ServiceProgress.jsx#L30) Edit an engagement milestone.
- [`submit` · L41](../ui/src/components/ui/ServiceProgress.jsx#L41) Save stage progress.
- [`ServiceProgressModal` · L81](../ui/src/components/ui/ServiceProgress.jsx#L81) Inspect and update the service timeline.

### ui/src/components/ui/UploadProgress.jsx

- [`splitName` · L12](../ui/src/components/ui/UploadProgress.jsx#L12) Separate name and extension.
- [`FileName` · L23](../ui/src/components/ui/UploadProgress.jsx#L23) Shorten a name while preserving its extension.
- [`statusLabel` · L34](../ui/src/components/ui/UploadProgress.jsx#L34) Describe transfer state.
- [`UploadStatus` · L40](../ui/src/components/ui/UploadProgress.jsx#L40) Show upload status text.
- [`batch` · L42](../ui/src/components/ui/UploadProgress.jsx#L42) Describe progress within a batch.
- [`UploadTrack` · L55](../ui/src/components/ui/UploadProgress.jsx#L55) Draw upload progress.
- [`UploadSpot` · L76](../ui/src/components/ui/UploadProgress.jsx#L76) Bind progress to the originating control.
- [`UploadField` · L96](../ui/src/components/ui/UploadProgress.jsx#L96) Present an upload field.
- [`UploadProgress` · L112](../ui/src/components/ui/UploadProgress.jsx#L112) Display ongoing transfers.

### ui/src/components/ui/listActions.js

- [`listActions` · L15](../ui/src/components/ui/listActions.js#L15) Build role-specific operations for selected records.
- [`path` · L17](../ui/src/components/ui/listActions.js#L17) Build the record endpoint.
- [`editable` · L18](../ui/src/components/ui/listActions.js#L18) Protect restricted rows.
- [`eligible` · L29](../ui/src/components/ui/listActions.js#L29) Check whether a row qualifies for the status update.
- [`run` · L32](../ui/src/components/ui/listActions.js#L32) Submit one permitted change for the status update.
- [`eligible` · L40](../ui/src/components/ui/listActions.js#L40) Check whether a row qualifies for archive or restore.
- [`run` · L41](../ui/src/components/ui/listActions.js#L41) Submit one permitted change for archive or restore.
- [`run` · L50](../ui/src/components/ui/listActions.js#L50) Submit one permitted change for deletion.
- [`eligible` · L57](../ui/src/components/ui/listActions.js#L57) Check whether a row qualifies for the service request.
- [`run` · L58](../ui/src/components/ui/listActions.js#L58) Submit one permitted change for the service request.
- [`eligible` · L68](../ui/src/components/ui/listActions.js#L68) Check whether a row qualifies for reactivating a record.
- [`run` · L69](../ui/src/components/ui/listActions.js#L69) Submit one permitted change for reactivating a record.
- [`eligible` · L77](../ui/src/components/ui/listActions.js#L77) Check whether a row qualifies for ending or reopening chat.
- [`run` · L78](../ui/src/components/ui/listActions.js#L78) Submit one permitted change for ending or reopening chat.
- [`eligible` · L83](../ui/src/components/ui/listActions.js#L83) Check whether a row qualifies for drive deletion.
- [`run` · L84](../ui/src/components/ui/listActions.js#L84) Submit one permitted change for drive deletion.
- [`eligible` · L87](../ui/src/components/ui/listActions.js#L87) Check whether a row qualifies for link revocation.
- [`run` · L88](../ui/src/components/ui/listActions.js#L88) Submit one permitted change for link revocation.

### ui/src/context/CrmContext.jsx

- [`CrmProvider` · L33](../ui/src/context/CrmContext.jsx#L33) Provide shared session, data and mutation commands.
- [`dismissToast` · L47](../ui/src/context/CrmContext.jsx#L47) Remove a temporary notice.
- [`notify` · L56](../ui/src/context/CrmContext.jsx#L56) Queue a temporary notice.
- [`closeModal` · L62](../ui/src/context/CrmContext.jsx#L62) Close the workspace dialog.
- [`openModal` · L63](../ui/src/context/CrmContext.jsx#L63) Open a named dialog with its data.
- [`clearSession` · L65](../ui/src/context/CrmContext.jsx#L65) Clear the local session.
- [`refresh` · L71](../ui/src/context/CrmContext.jsx#L71) Reload permitted workspace data.
- [`authenticate` · L140](../ui/src/context/CrmContext.jsx#L140) Establish the session from a sign-in response.
- [`change` · L150](../ui/src/context/CrmContext.jsx#L150) Run a guarded write and synchronize the workspace.
- [`changeWithFile` · L178](../ui/src/context/CrmContext.jsx#L178) Upload an attachment before saving its parent.
- [`add` · L191](../ui/src/context/CrmContext.jsx#L191) Create a resource.
- [`update` · L192](../ui/src/context/CrmContext.jsx#L192) Patch a resource.
- [`logoPayload` · L194](../ui/src/context/CrmContext.jsx#L194) Prepare a company image for upload.
- [`updateOwnSettings` · L234](../ui/src/context/CrmContext.jsx#L234) Save account preferences and profile data.
- [`updateOwnPhoto` · L235](../ui/src/context/CrmContext.jsx#L235) Set or remove the account photo.
- [`addClient` · L239](../ui/src/context/CrmContext.jsx#L239) Create a client company.
- [`updateClient` · L240](../ui/src/context/CrmContext.jsx#L240) Save client changes.
- [`addEngagement` · L241](../ui/src/context/CrmContext.jsx#L241) Add a service to a company.
- [`addServiceType` · L242](../ui/src/context/CrmContext.jsx#L242) Create a catalog entry.
- [`updateServiceType` · L243](../ui/src/context/CrmContext.jsx#L243) Edit a catalog entry.
- [`updateEngagement` · L244](../ui/src/context/CrmContext.jsx#L244) Update a service engagement.
- [`updateEngagementProgress` · L245](../ui/src/context/CrmContext.jsx#L245) Save milestone changes.
- [`updateReservation` · L247](../ui/src/context/CrmContext.jsx#L247) Change a booking.
- [`requestService` · L248](../ui/src/context/CrmContext.jsx#L248) Submit a portal service request.
- [`cancelServiceRequest` · L249](../ui/src/context/CrmContext.jsx#L249) Cancel a pending request.
- [`updateClientLogo` · L250](../ui/src/context/CrmContext.jsx#L250) Update a staff-managed client logo.
- [`updateCompanyLogo` · L252](../ui/src/context/CrmContext.jsx#L252) Update the portal company logo.
- [`switchPrimaryContact` · L254](../ui/src/context/CrmContext.jsx#L254) Switch the company’s primary person.
- [`makeCompanyAdmin` · L256](../ui/src/context/CrmContext.jsx#L256) Transfer company administration.
- [`updateCompanyProfile` · L258](../ui/src/context/CrmContext.jsx#L258) Submit contact or legal changes.
- [`cancelProfileRequest` · L259](../ui/src/context/CrmContext.jsx#L259) Withdraw a pending change.
- [`approveProfileRequest` · L260](../ui/src/context/CrmContext.jsx#L260) Accept proposed legal details.
- [`declineProfileRequest` · L261](../ui/src/context/CrmContext.jsx#L261) Reject proposed legal details.
- [`deleteRecord` · L263](../ui/src/context/CrmContext.jsx#L263) Request soft deletion.
- [`deleteServiceRequest` · L264](../ui/src/context/CrmContext.jsx#L264) Remove a portal service request.
- [`declineServiceRequest` · L265](../ui/src/context/CrmContext.jsx#L265) Reject a requested service.
- [`addDocument` · L267](../ui/src/context/CrmContext.jsx#L267) Create a document request.
- [`updateDocument` · L268](../ui/src/context/CrmContext.jsx#L268) Update a checklist item.
- [`uploadPortalDocument` · L269](../ui/src/context/CrmContext.jsx#L269) Submit a company document.
- [`downloadDocument` · L271](../ui/src/context/CrmContext.jsx#L271) Retrieve a checklist attachment.
- [`addTask` · L272](../ui/src/context/CrmContext.jsx#L272) Create an assigned task.
- [`updateTask` · L273](../ui/src/context/CrmContext.jsx#L273) Edit task details.
- [`moveTask` · L274](../ui/src/context/CrmContext.jsx#L274) Change task status.
- [`sendTaskReminder` · L275](../ui/src/context/CrmContext.jsx#L275) Trigger a task reminder.
- [`addCommunication` · L276](../ui/src/context/CrmContext.jsx#L276) Save an interaction.
- [`setFollowUpReminder` · L277](../ui/src/context/CrmContext.jsx#L277) Toggle a follow-up reminder.
- [`completeFollowUp` · L278](../ui/src/context/CrmContext.jsx#L278) Mark an interaction complete.
- [`addInvoice` · L279](../ui/src/context/CrmContext.jsx#L279) Create a bill.
- [`issueInvoice` · L280](../ui/src/context/CrmContext.jsx#L280) Issue a reviewed draft.
- [`discardDraftInvoice` · L281](../ui/src/context/CrmContext.jsx#L281) Remove an unissued draft.
- [`recordPayment` · L282](../ui/src/context/CrmContext.jsx#L282) Apply a payment to one invoice.
- [`recordClientPayment` · L285](../ui/src/context/CrmContext.jsx#L285) Apply a payment across selected invoices.
- [`inviteUser` · L287](../ui/src/context/CrmContext.jsx#L287) Invite a member.
- [`renewInvitation` · L292](../ui/src/context/CrmContext.jsx#L292) Replace an invitation.
- [`updateUser` · L293](../ui/src/context/CrmContext.jsx#L293) Update member access.
- [`loginWithCredentials` · L294](../ui/src/context/CrmContext.jsx#L294) Sign in with email and password.
- [`acceptInvitation` · L295](../ui/src/context/CrmContext.jsx#L295) Activate an invited account.
- [`telegramSignIn` · L297](../ui/src/context/CrmContext.jsx#L297) Sign in using Telegram launch data.
- [`telegramLink` · L307](../ui/src/context/CrmContext.jsx#L307) Link Telegram to a CRM account.
- [`signOut` · L309](../ui/src/context/CrmContext.jsx#L309) End the current session.
- [`submitReservation` · L313](../ui/src/context/CrmContext.jsx#L313) Submit a public consultation request.
- [`useChangesLocked` · L324](../ui/src/context/CrmContext.jsx#L324) Expose the offline write lock.
- [`useCrm` · L329](../ui/src/context/CrmContext.jsx#L329) Read the workspace context.

### ui/src/context/useBackendStatus.js

- [`useBackendStatus` · L10](../ui/src/context/useBackendStatus.js#L10) Monitor API connectivity.
- [`logConnection` · L21](../ui/src/context/useBackendStatus.js#L21) Record a connection check.
- [`checkBackend` · L25](../ui/src/context/useBackendStatus.js#L25) Probe service health.
- [`schedule` · L43](../ui/src/context/useBackendStatus.js#L43) Arrange the next check.
- [`visible` · L56](../ui/src/context/useBackendStatus.js#L56) React to browser visibility changes.

### ui/src/lib/avatars.js

- [`load` · L8](../ui/src/lib/avatars.js#L8) Load an account or company image.
- [`isApiPicture` · L20](../ui/src/lib/avatars.js#L20) Recognize an API photo reference.
- [`useAvatarSource` · L23](../ui/src/lib/avatars.js#L23) Provide the avatar image URL.
- [`initialsOf` · L36](../ui/src/lib/avatars.js#L36) Derive fallback initials.

### ui/src/lib/billingDocuments.js

- [`invoiceDocument` · L3](../ui/src/lib/billingDocuments.js#L3) Describe an invoice for the PDF and link tools.
- [`receiptDocument` · L10](../ui/src/lib/billingDocuments.js#L10) Describe an individual receipt.
- [`savedDocument` · L17](../ui/src/lib/billingDocuments.js#L17) Describe a billing document saved in Files.
- [`linkUrl` · L24](../ui/src/lib/billingDocuments.js#L24) Build a public document URL.
- [`copyText` · L27](../ui/src/lib/billingDocuments.js#L27) Put text on the clipboard.

### ui/src/lib/companyDetails.js

- [`requestDay` · L23](../ui/src/lib/companyDetails.js#L23) Format the day of a company request.

### ui/src/lib/companyPeople.js

- [`same` · L5](../ui/src/lib/companyPeople.js#L5) Compare possible identity matches.
- [`companyPeople` · L8](../ui/src/lib/companyPeople.js#L8) Combine contacts and linked accounts.
- [`link` · L28](../ui/src/lib/companyPeople.js#L28) Connect a person to a matching account.
- [`rank` · L44](../ui/src/lib/companyPeople.js#L44) Order company people for display.
- [`loginCounts` · L48](../ui/src/lib/companyPeople.js#L48) Summarize company login states.
- [`status` · L49](../ui/src/lib/companyPeople.js#L49) Read a person’s login status.

### ui/src/lib/consultationMessages.js

- [`newRequestId` · L9](../ui/src/lib/consultationMessages.js#L9) Identify one delivery attempt.
- [`noticeKind` · L12](../ui/src/lib/consultationMessages.js#L12) Choose the kind of booking update.
- [`format` · L28](../ui/src/lib/consultationMessages.js#L28) Format localized consultation text.
- [`format` · L33](../ui/src/lib/consultationMessages.js#L33) Format localized consultation text.
- [`format` · L38](../ui/src/lib/consultationMessages.js#L38) Format localized consultation text.
- [`appointmentLabel` · L42](../ui/src/lib/consultationMessages.js#L42) Format the appointment date.
- [`consultationMessage` · L50](../ui/src/lib/consultationMessages.js#L50) Compose an update in the chosen language.
- [`mailtoLink` · L79](../ui/src/lib/consultationMessages.js#L79) Prepare an email app link.
- [`field` · L80](../ui/src/lib/consultationMessages.js#L80) Encode a message field.
- [`smsLink` · L85](../ui/src/lib/consultationMessages.js#L85) Prepare a phone messaging link.

### ui/src/lib/contactChannels.js

- [`phoneNumber` · L5](../ui/src/lib/contactChannels.js#L5) Normalize a phone number.
- [`contactChannels` · L15](../ui/src/lib/contactChannels.js#L15) List usable contact methods for a person.

### ui/src/lib/crmFiles.js

- [`uploadFile` · L10](../ui/src/lib/crmFiles.js#L10) Stream a selected file to the API.
- [`request.upload.onprogress` · L25](../ui/src/lib/crmFiles.js#L25) Report bytes transferred.
- [`request.onload` · L28](../ui/src/lib/crmFiles.js#L28) Handle the upload response.
- [`request.onerror` · L38](../ui/src/lib/crmFiles.js#L38) Report a transport error.
- [`filePayload` · L44](../ui/src/lib/crmFiles.js#L44) Prepare an uploaded file reference.
- [`inlineFilePayload` · L51](../ui/src/lib/crmFiles.js#L51) Read a small inline attachment.
- [`reader.onload` · L58](../ui/src/lib/crmFiles.js#L58) Resolve the file reader result.
- [`reader.onerror` · L59](../ui/src/lib/crmFiles.js#L59) Handle file reading failure.
- [`downloadFile` · L67](../ui/src/lib/crmFiles.js#L67) Save a response as a local file.
- [`looksLikeImage` · L79](../ui/src/lib/crmFiles.js#L79) Check supported image indicators.
- [`startsWith` · L83](../ui/src/lib/crmFiles.js#L83) Compare leading bytes.
- [`ascii` · L87](../ui/src/lib/crmFiles.js#L87) Convert an ASCII marker to byte values.
- [`sniffImage` · L90](../ui/src/lib/crmFiles.js#L90) Recognize the actual image format.
- [`imageBlob` · L101](../ui/src/lib/crmFiles.js#L101) Retrieve a validated image for preview.

### ui/src/lib/dashboard.js

- [`sortTodos` · L10](../ui/src/lib/dashboard.js#L10) Order dashboard actions by urgency.
- [`greeting` · L15](../ui/src/lib/dashboard.js#L15) Choose a time-sensitive greeting.
- [`dueTone` · L23](../ui/src/lib/dashboard.js#L23) Choose urgency styling.
- [`useDueChip` · L28](../ui/src/lib/dashboard.js#L28) Format deadline labels.

### ui/src/lib/dataTransfer.js

- [`day` · L6](../ui/src/lib/dataTransfer.js#L6) Normalize an exported date.
- [`yesNo` · L7](../ui/src/lib/dataTransfer.js#L7) Render a boolean as Yes or No.
- [`agents` · L8](../ui/src/lib/dataTransfer.js#L8) Combine assigned agents for a spreadsheet cell.
- [`value` · L11](../ui/src/lib/dataTransfer.js#L11) Read or format the “Client ID” column for export.
- [`value` · L12](../ui/src/lib/dataTransfer.js#L12) Read or format the “Company name” column for export.
- [`value` · L13](../ui/src/lib/dataTransfer.js#L13) Read or format the “Registration number” column for export.
- [`value` · L14](../ui/src/lib/dataTransfer.js#L14) Read or format the “Business type” column for export.
- [`value` · L15](../ui/src/lib/dataTransfer.js#L15) Read or format the “Tax / VAT TIN” column for export.
- [`value` · L16](../ui/src/lib/dataTransfer.js#L16) Read or format the “Contact person” column for export.
- [`value` · L17](../ui/src/lib/dataTransfer.js#L17) Read or format the “Phone” column for export.
- [`value` · L18](../ui/src/lib/dataTransfer.js#L18) Read or format the “Contact email” column for export.
- [`value` · L19](../ui/src/lib/dataTransfer.js#L19) Read or format the “Company email” column for export.
- [`value` · L20](../ui/src/lib/dataTransfer.js#L20) Read or format the “Address” column for export.
- [`value` · L21](../ui/src/lib/dataTransfer.js#L21) Read or format the “Primary service” column for export.
- [`value` · L22](../ui/src/lib/dataTransfer.js#L22) Read or format the “Status” column for export.
- [`value` · L23](../ui/src/lib/dataTransfer.js#L23) Read or format the “Agent” column for export.
- [`value` · L24](../ui/src/lib/dataTransfer.js#L24) Read or format the “Notes” column for export.
- [`value` · L25](../ui/src/lib/dataTransfer.js#L25) Read or format the “Created on” column for export.
- [`value` · L26](../ui/src/lib/dataTransfer.js#L26) Read or format the “Last activity” column for export.
- [`value` · L30](../ui/src/lib/dataTransfer.js#L30) Read or format the “Contact ID” column for export.
- [`value` · L31](../ui/src/lib/dataTransfer.js#L31) Read or format the “Name” column for export.
- [`value` · L32](../ui/src/lib/dataTransfer.js#L32) Read or format the “Client ID” column for export.
- [`value` · L33](../ui/src/lib/dataTransfer.js#L33) Read or format the “Client” column for export.
- [`value` · L34](../ui/src/lib/dataTransfer.js#L34) Read or format the “Job title” column for export.
- [`value` · L35](../ui/src/lib/dataTransfer.js#L35) Read or format the “Email” column for export.
- [`value` · L36](../ui/src/lib/dataTransfer.js#L36) Read or format the “Phone” column for export.
- [`value` · L37](../ui/src/lib/dataTransfer.js#L37) Read or format the “Telegram username” column for export.
- [`value` · L38](../ui/src/lib/dataTransfer.js#L38) Read or format the “Primary contact” column for export.
- [`value` · L39](../ui/src/lib/dataTransfer.js#L39) Read or format the “Archived” column for export.
- [`value` · L40](../ui/src/lib/dataTransfer.js#L40) Read or format the “Notes” column for export.
- [`value` · L44](../ui/src/lib/dataTransfer.js#L44) Read or format the “Service ID” column for export.
- [`value` · L45](../ui/src/lib/dataTransfer.js#L45) Read or format the “Client ID” column for export.
- [`value` · L46](../ui/src/lib/dataTransfer.js#L46) Read or format the “Client” column for export.
- [`value` · L47](../ui/src/lib/dataTransfer.js#L47) Read or format the “Service” column for export.
- [`value` · L48](../ui/src/lib/dataTransfer.js#L48) Read or format the “Cycle” column for export.
- [`value` · L50](../ui/src/lib/dataTransfer.js#L50) Read or format the “Start date” column for export.
- [`value` · L51](../ui/src/lib/dataTransfer.js#L51) Read or format the “End date” column for export.
- [`value` · L52](../ui/src/lib/dataTransfer.js#L52) Read or format the “Status” column for export.
- [`value` · L53](../ui/src/lib/dataTransfer.js#L53) Read or format the “Progress %” column for export.
- [`value` · L54](../ui/src/lib/dataTransfer.js#L54) Read or format the “Fee” column for export.
- [`value` · L58](../ui/src/lib/dataTransfer.js#L58) Read or format the “Task ID” column for export.
- [`value` · L59](../ui/src/lib/dataTransfer.js#L59) Read or format the “Title” column for export.
- [`value` · L61](../ui/src/lib/dataTransfer.js#L61) Read or format the “Client ID” column for export.
- [`value` · L62](../ui/src/lib/dataTransfer.js#L62) Read or format the “Client” column for export.
- [`value` · L63](../ui/src/lib/dataTransfer.js#L63) Read or format the “Service” column for export.
- [`value` · L64](../ui/src/lib/dataTransfer.js#L64) Read or format the “Assignee” column for export.
- [`value` · L65](../ui/src/lib/dataTransfer.js#L65) Read or format the “Due date” column for export.
- [`value` · L66](../ui/src/lib/dataTransfer.js#L66) Read or format the “Priority” column for export.
- [`value` · L67](../ui/src/lib/dataTransfer.js#L67) Read or format the “Status” column for export.
- [`value` · L68](../ui/src/lib/dataTransfer.js#L68) Read or format the “Overdue” column for export.
- [`value` · L69](../ui/src/lib/dataTransfer.js#L69) Read or format the “Notes” column for export.
- [`value` · L73](../ui/src/lib/dataTransfer.js#L73) Read or format the “Invoice” column for export.
- [`value` · L74](../ui/src/lib/dataTransfer.js#L74) Read or format the “Client ID” column for export.
- [`value` · L75](../ui/src/lib/dataTransfer.js#L75) Read or format the “Client” column for export.
- [`value` · L76](../ui/src/lib/dataTransfer.js#L76) Read or format the “Items” column for export.
- [`value` · L77](../ui/src/lib/dataTransfer.js#L77) Read or format the “Issued” column for export.
- [`value` · L78](../ui/src/lib/dataTransfer.js#L78) Read or format the “Due” column for export.
- [`value` · L79](../ui/src/lib/dataTransfer.js#L79) Read or format the “Subtotal” column for export.
- [`value` · L80](../ui/src/lib/dataTransfer.js#L80) Read or format the “VAT %” column for export.
- [`value` · L81](../ui/src/lib/dataTransfer.js#L81) Read or format the “VAT” column for export.
- [`value` · L82](../ui/src/lib/dataTransfer.js#L82) Read or format the “Total” column for export.
- [`value` · L83](../ui/src/lib/dataTransfer.js#L83) Read or format the “Paid” column for export.
- [`value` · L84](../ui/src/lib/dataTransfer.js#L84) Read or format the “Balance” column for export.
- [`value` · L85](../ui/src/lib/dataTransfer.js#L85) Read or format the “Status” column for export.
- [`value` · L86](../ui/src/lib/dataTransfer.js#L86) Read or format the “Overdue” column for export.
- [`value` · L90](../ui/src/lib/dataTransfer.js#L90) Read or format the “Receipt” column for export.
- [`value` · L91](../ui/src/lib/dataTransfer.js#L91) Read or format the “Invoice” column for export.
- [`value` · L92](../ui/src/lib/dataTransfer.js#L92) Read or format the “Client ID” column for export.
- [`value` · L93](../ui/src/lib/dataTransfer.js#L93) Read or format the “Client” column for export.
- [`value` · L94](../ui/src/lib/dataTransfer.js#L94) Read or format the “Date” column for export.
- [`value` · L95](../ui/src/lib/dataTransfer.js#L95) Read or format the “Amount” column for export.
- [`value` · L96](../ui/src/lib/dataTransfer.js#L96) Read or format the “Type” column for export.
- [`value` · L97](../ui/src/lib/dataTransfer.js#L97) Read or format the “Method” column for export.
- [`value` · L98](../ui/src/lib/dataTransfer.js#L98) Read or format the “Reference” column for export.
- [`value` · L99](../ui/src/lib/dataTransfer.js#L99) Read or format the “Combined payment” column for export.
- [`value` · L100](../ui/src/lib/dataTransfer.js#L100) Read or format the “Simulated” column for export.
- [`value` · L104](../ui/src/lib/dataTransfer.js#L104) Read or format the “Reference” column for export.
- [`value` · L105](../ui/src/lib/dataTransfer.js#L105) Read or format the “Name” column for export.
- [`value` · L106](../ui/src/lib/dataTransfer.js#L106) Read or format the “Email” column for export.
- [`value` · L107](../ui/src/lib/dataTransfer.js#L107) Read or format the “Phone” column for export.
- [`value` · L108](../ui/src/lib/dataTransfer.js#L108) Read or format the “Telegram username” column for export.
- [`value` · L109](../ui/src/lib/dataTransfer.js#L109) Read or format the “Company” column for export.
- [`value` · L110](../ui/src/lib/dataTransfer.js#L110) Read or format the “Company type” column for export.
- [`value` · L111](../ui/src/lib/dataTransfer.js#L111) Read or format the “Service interest” column for export.
- [`value` · L112](../ui/src/lib/dataTransfer.js#L112) Read or format the “Status” column for export.
- [`value` · L113](../ui/src/lib/dataTransfer.js#L113) Read or format the “Appointment” column for export.
- [`value` · L114](../ui/src/lib/dataTransfer.js#L114) Read or format the “Received” column for export.
- [`value` · L115](../ui/src/lib/dataTransfer.js#L115) Read or format the “Client ID” column for export.
- [`value` · L116](../ui/src/lib/dataTransfer.js#L116) Read or format the “Message” column for export.
- [`value` · L117](../ui/src/lib/dataTransfer.js#L117) Read or format the “Notes” column for export.
- [`describe` · L126](../ui/src/lib/dataTransfer.js#L126) Describe a record in the export picker.
- [`rows` · L127](../ui/src/lib/dataTransfer.js#L127) Collect the rows for this output sheet.
- [`describe` · L132](../ui/src/lib/dataTransfer.js#L132) Describe a record in the export picker.
- [`rows` · L133](../ui/src/lib/dataTransfer.js#L133) Collect the rows for this output sheet.
- [`describe` · L138](../ui/src/lib/dataTransfer.js#L138) Describe a record in the export picker.
- [`rows` · L139](../ui/src/lib/dataTransfer.js#L139) Collect the rows for this output sheet.
- [`describe` · L144](../ui/src/lib/dataTransfer.js#L144) Describe a record in the export picker.
- [`rows` · L148](../ui/src/lib/dataTransfer.js#L148) Collect the rows for this output sheet.
- [`describe` · L153](../ui/src/lib/dataTransfer.js#L153) Describe a record in the export picker.
- [`rows` · L157](../ui/src/lib/dataTransfer.js#L157) Collect the rows for this output sheet.
- [`describe` · L162](../ui/src/lib/dataTransfer.js#L162) Describe a record in the export picker.
- [`rows` · L165](../ui/src/lib/dataTransfer.js#L165) Collect the rows for this output sheet.
- [`rows` · L170](../ui/src/lib/dataTransfer.js#L170) Collect the rows for this output sheet.
- [`exportSheets` · L185](../ui/src/lib/dataTransfer.js#L185) Resolve sheets and columns for selected records.
- [`table` · L196](../ui/src/lib/dataTransfer.js#L196) Convert a sheet to cell values.
- [`exportFile` · L204](../ui/src/lib/dataTransfer.js#L204) Generate an Excel workbook or CSV.
- [`shown` · L219](../ui/src/lib/dataTransfer.js#L219) Format a display value.
- [`pdfRequest` · L229](../ui/src/lib/dataTransfer.js#L229) Prepare a localized PDF export request.
- [`simple` · L348](../ui/src/lib/dataTransfer.js#L348) Normalize a column heading.
- [`mapColumns` · L352](../ui/src/lib/dataTransfer.js#L352) Match uploaded headers to import fields.
- [`listText` · L378](../ui/src/lib/dataTransfer.js#L378) Format a localized list.
- [`importMessage` · L387](../ui/src/lib/dataTransfer.js#L387) Translate row validation feedback.
- [`templateFile` · L398](../ui/src/lib/dataTransfer.js#L398) Generate a blank import template.

### ui/src/lib/dates.js

- [`dateKey` · L9](../ui/src/lib/dates.js#L9) Normalize a calendar date.
- [`timestampKey` · L19](../ui/src/lib/dates.js#L19) Extract a day from a timestamp.
- [`todayKey` · L26](../ui/src/lib/dates.js#L26) Get today with an optional day offset.
- [`dateLabel` · L32](../ui/src/lib/dates.js#L32) Format a readable date.
- [`dueWithin` · L37](../ui/src/lib/dates.js#L37) Check a due-date window.
- [`reportingRange` · L42](../ui/src/lib/dates.js#L42) Calculate period boundaries.
- [`activitySeries` · L59](../ui/src/lib/dates.js#L59) Group activity into time buckets.

### ui/src/lib/drive.js

- [`drivePath` · L5](../ui/src/lib/drive.js#L5) Build the drive listing URL.
- [`item` · L9](../ui/src/lib/drive.js#L9) Address one drive item.
- [`createFolder` · L12](../ui/src/lib/drive.js#L12) Create a folder.
- [`addFile` · L13](../ui/src/lib/drive.js#L13) Register an uploaded file.
- [`rename` · L14](../ui/src/lib/drive.js#L14) Change an item’s name.
- [`remove` · L16](../ui/src/lib/drive.js#L16) Delete the appropriate file type.
- [`shares` · L17](../ui/src/lib/drive.js#L17) Read current grants.
- [`saveShares` · L18](../ui/src/lib/drive.js#L18) Replace current grants.
- [`targets` · L19](../ui/src/lib/drive.js#L19) Find sharing recipients.
- [`downloadPath` · L22](../ui/src/lib/drive.js#L22) Select the correct download endpoint.
- [`whereFor` · L25](../ui/src/lib/drive.js#L25) Describe the destination folder.
- [`fileKind` · L34](../ui/src/lib/drive.js#L34) Classify a file by extension.

### ui/src/lib/listFilters.js

- [`worthFiltering` · L16](../ui/src/lib/listFilters.js#L16) Show extra filters only above five rows.
- [`listOf` · L18](../ui/src/lib/listFilters.js#L18) Sort distinct nonempty options.
- [`fixed` · L19](../ui/src/lib/listFilters.js#L19) Build choices for fixed values.
- [`test` · L19](../ui/src/lib/listFilters.js#L19) Match a record against the selected filter value. `read(row) === value`
- [`found` · L21](../ui/src/lib/listFilters.js#L21) Derive useful choices from available records.
- [`test` · L23](../ui/src/lib/listFilters.js#L23) Match a record against the selected filter value. `[read(row)].flat().includes(value)`
- [`byClient` · L26](../ui/src/lib/listFilters.js#L26) Group options by company.
- [`test` · L31](../ui/src/lib/listFilters.js#L31) Match a record against the selected filter value. `(row.clientId || 'none') === value`
- [`happened` · L36](../ui/src/lib/listFilters.js#L36) Build past-date filters.
- [`on` · L41](../ui/src/lib/listFilters.js#L41) Apply a test to a normalized date.
- [`due` · L54](../ui/src/lib/listFilters.js#L54) Build deadline filters.
- [`test` · L57](../ui/src/lib/listFilters.js#L57) Match a record against the selected filter value. `{ const day = dateKey(read(row)); return open(row) && Boolean(day) && day < today; }`
- [`test` · L58](../ui/src/lib/listFilters.js#L58) Match a record against “Today”.
- [`test` · L59](../ui/src/lib/listFilters.js#L59) Match a record against “Next 7 days”.
- [`test` · L60](../ui/src/lib/listFilters.js#L60) Match a record against “Next 30 days”.
- [`test` · L61](../ui/src/lib/listFilters.js#L61) Match a record against the selected filter value. `open(row) && !dateKey(read(row))`
- [`clientFilters` · L65](../ui/src/lib/listFilters.js#L65) Offer company, ownership, service and activity filters.
- [`idsOf` · L69](../ui/src/lib/listFilters.js#L69) Collect matching IDs.
- [`inSet` · L70](../ui/src/lib/listFilters.js#L70) Check membership.
- [`notIn` · L71](../ui/src/lib/listFilters.js#L71) Check nonmembership.
- [`accounts` · L76](../ui/src/lib/listFilters.js#L76) Evaluate linked logins.
- [`activeSince` · L78](../ui/src/lib/listFilters.js#L78) Match recent activity.
- [`quietFor` · L79](../ui/src/lib/listFilters.js#L79) Match clients with no recent activity.
- [`test` · L86](../ui/src/lib/listFilters.js#L86) Match a record against the selected filter value. `client.primaryService.toLowerCase() === name.toLowerCase() || receiving.has(client.id)`
- [`test` · L110](../ui/src/lib/listFilters.js#L110) Match a record against “Invited, not joined yet”.
- [`isTaskOverdue` · L123](../ui/src/lib/listFilters.js#L123) Detect overdue unfinished tasks.
- [`taskFilters` · L126](../ui/src/lib/listFilters.js#L126) Filter tasks by work, date and assignment.
- [`open` · L133](../ui/src/lib/listFilters.js#L133) Identify unfinished work.
- [`isDone` · L139](../ui/src/lib/listFilters.js#L139) Check task completion.
- [`serviceFilters` · L142](../ui/src/lib/listFilters.js#L142) Filter engagements by stage and responsibility.
- [`percent` · L144](../ui/src/lib/listFilters.js#L144) Read progress percentage.
- [`lateStep` · L145](../ui/src/lib/listFilters.js#L145) Detect overdue service stages.
- [`test` · L157](../ui/src/lib/listFilters.js#L157) Match a record against “Not started”.
- [`test` · L158](../ui/src/lib/listFilters.js#L158) Match a record against “In progress”.
- [`test` · L159](../ui/src/lib/listFilters.js#L159) Match a record against “All steps done”.
- [`open` · L161](../ui/src/lib/listFilters.js#L161) Identify unfinished engagements.
- [`isReceived` · L167](../ui/src/lib/listFilters.js#L167) Recognize a received document.
- [`toReview` · L169](../ui/src/lib/listFilters.js#L169) Find submissions needing review.
- [`documentFilters` · L171](../ui/src/lib/listFilters.js#L171) Build document checklist filters.
- [`test` · L176](../ui/src/lib/listFilters.js#L176) Match a record against “Outstanding only”.
- [`test` · L180](../ui/src/lib/listFilters.js#L180) Match a record against “Has a file”.
- [`test` · L181](../ui/src/lib/listFilters.js#L181) Match a record against “No file yet”.
- [`open` · L183](../ui/src/lib/listFilters.js#L183) Find outstanding requests.
- [`reservationFilters` · L188](../ui/src/lib/listFilters.js#L188) Offer consultation filters.
- [`waiting` · L189](../ui/src/lib/listFilters.js#L189) Identify waiting bookings.
- [`test` · L197](../ui/src/lib/listFilters.js#L197) Match a record against “Nothing sent yet”.
- [`test` · L198](../ui/src/lib/listFilters.js#L198) Match a record against “Sent”.
- [`test` · L199](../ui/src/lib/listFilters.js#L199) Match a record against “Not delivered”.
- [`contactFilters` · L205](../ui/src/lib/listFilters.js#L205) Build person, company and contactability filters.
- [`test` · L208](../ui/src/lib/listFilters.js#L208) Match a record against “Contact status”.
- [`test` · L209](../ui/src/lib/listFilters.js#L209) Match a record against “Archived”.
- [`test` · L211](../ui/src/lib/listFilters.js#L211) Match a record against “Primary contact”.
- [`test` · L212](../ui/src/lib/listFilters.js#L212) Match a record against “Other contacts”.
- [`test` · L215](../ui/src/lib/listFilters.js#L215) Match a record against “Has email”.
- [`test` · L216](../ui/src/lib/listFilters.js#L216) Match a record against “Has phone”.
- [`test` · L217](../ui/src/lib/listFilters.js#L217) Match a record against “Has Telegram username”.
- [`test` · L218](../ui/src/lib/listFilters.js#L218) Match a record against “Started the Telegram bot”.
- [`test` · L221](../ui/src/lib/listFilters.js#L221) Match a record against “No email”.
- [`test` · L222](../ui/src/lib/listFilters.js#L222) Match a record against “No phone number”.
- [`test` · L223](../ui/src/lib/listFilters.js#L223) Match a record against “No Telegram username”.
- [`collectFilters` · L229](../ui/src/lib/listFilters.js#L229) Filter clients by collection needs.
- [`test` · L232](../ui/src/lib/listFilters.js#L232) Match a record against “Overdue invoices”.
- [`test` · L233](../ui/src/lib/listFilters.js#L233) Match a record against “Unpaid invoices”.
- [`test` · L234](../ui/src/lib/listFilters.js#L234) Match a record against “Services to bill”.
- [`test` · L237](../ui/src/lib/listFilters.js#L237) Match a record against “Next 7 days”.
- [`test` · L238](../ui/src/lib/listFilters.js#L238) Match a record against “Next 30 days”.
- [`test` · L239](../ui/src/lib/listFilters.js#L239) Match a record against “Over 30 days late”.
- [`invoiceFilters` · L244](../ui/src/lib/listFilters.js#L244) Filter bills by payment status and dates.
- [`test` · L248](../ui/src/lib/listFilters.js#L248) Match a record against “Overdue”.
- [`open` · L251](../ui/src/lib/listFilters.js#L251) Identify unpaid invoices.
- [`receiptFilters` · L257](../ui/src/lib/listFilters.js#L257) Filter individual payments and receipts.
- [`test` · L260](../ui/src/lib/listFilters.js#L260) Match a record against the selected filter value. `option.test(invoice)`
- [`noteFilters` · L266](../ui/src/lib/listFilters.js#L266) Filter interaction notes.
- [`open` · L267](../ui/src/lib/listFilters.js#L267) Identify unfinished follow-ups.
- [`test` · L271](../ui/src/lib/listFilters.js#L271) Match a record against the selected filter value. `item.statusType === value`
- [`archiveFilters` · L281](../ui/src/lib/listFilters.js#L281) Filter finished records.
- [`personFilters` · L290](../ui/src/lib/listFilters.js#L290) Filter people on the company page.
- [`login` · L291](../ui/src/lib/listFilters.js#L291) Read the associated portal login.
- [`test` · L294](../ui/src/lib/listFilters.js#L294) Match a record against “Can sign in”.
- [`test` · L295](../ui/src/lib/listFilters.js#L295) Match a record against “Invited”.
- [`test` · L296](../ui/src/lib/listFilters.js#L296) Match a record against “No login”.
- [`test` · L299](../ui/src/lib/listFilters.js#L299) Match a record against “Primary contact”.
- [`test` · L300](../ui/src/lib/listFilters.js#L300) Match a record against “Company admin”.
- [`test` · L301](../ui/src/lib/listFilters.js#L301) Match a record against “Other contacts”.
- [`activityFilters` · L306](../ui/src/lib/listFilters.js#L306) Offer activity history filters.
- [`memberFilters` · L310](../ui/src/lib/listFilters.js#L310) Filter workspace members.
- [`signedIn` · L312](../ui/src/lib/listFilters.js#L312) Check member sign-in activity.
- [`test` · L314](../ui/src/lib/listFilters.js#L314) Match a record against “Last 7 days”.
- [`test` · L315](../ui/src/lib/listFilters.js#L315) Match a record against “Last 30 days”.
- [`test` · L316](../ui/src/lib/listFilters.js#L316) Match a record against “Not in the last 30 days”.
- [`test` · L317](../ui/src/lib/listFilters.js#L317) Match a record against “Never signed in”.
- [`test` · L321](../ui/src/lib/listFilters.js#L321) Match a record against “Filter by role”.
- [`test` · L329](../ui/src/lib/listFilters.js#L329) Match a record against “Company admin”.
- [`test` · L330](../ui/src/lib/listFilters.js#L330) Match a record against “User”.
- [`typeOfItem` · L337](../ui/src/lib/listFilters.js#L337) Identify the type of file entry.
- [`fileTypeOptions` · L339](../ui/src/lib/listFilters.js#L339) Build file category choices.
- [`test` · L342](../ui/src/lib/listFilters.js#L342) Match a record against the selected filter value. `typeOfItem(item) === value`
- [`billingFileOptions` · L346](../ui/src/lib/listFilters.js#L346) Build saved billing file options.
- [`test` · L348](../ui/src/lib/listFilters.js#L348) Match a record against “Invoices”.
- [`test` · L349](../ui/src/lib/listFilters.js#L349) Match a record against “Receipts”.
- [`test` · L350](../ui/src/lib/listFilters.js#L350) Match a record against “Signed”.
- [`test` · L351](../ui/src/lib/listFilters.js#L351) Match a record against “Updated after signing”.
- [`test` · L352](../ui/src/lib/listFilters.js#L352) Match a record against “With a working link”.
- [`eventFilters` · L360](../ui/src/lib/listFilters.js#L360) Filter calendar entries.
- [`test` · L365](../ui/src/lib/listFilters.js#L365) Match a record against the selected filter value. `event.everyone || option.test(event)`
- [`test` · L367](../ui/src/lib/listFilters.js#L367) Match a record against the selected filter value. `event.everyone || option.test(event)`
- [`isoDay` · L374](../ui/src/lib/listFilters.js#L374) Normalize a calendar day.
- [`portalDocumentFilters` · L376](../ui/src/lib/listFilters.js#L376) Filter portal upload and review states.
- [`requestFilters` · L389](../ui/src/lib/listFilters.js#L389) Filter service requests.
- [`sentFileFilters` · L394](../ui/src/lib/listFilters.js#L394) Filter previously sent files.
- [`checklist` · L395](../ui/src/lib/listFilters.js#L395) Identify checklist attachments.
- [`test` · L399](../ui/src/lib/listFilters.js#L399) Match a record against “Sent in messages”.
- [`test` · L402](../ui/src/lib/listFilters.js#L402) Match a record against the selected filter value. `checklist(file) && file.status === value`
- [`test` · L404](../ui/src/lib/listFilters.js#L404) Match a record against the selected filter value. `option.test({ name: file.fileName })`
- [`reportFilters` · L410](../ui/src/lib/listFilters.js#L410) Filter published reports.
- [`test` · L416](../ui/src/lib/listFilters.js#L416) Match a record against “Has a file”.
- [`test` · L417](../ui/src/lib/listFilters.js#L417) Match a record against “No file”.
- [`portalHistoryFilters` · L423](../ui/src/lib/listFilters.js#L423) Filter completed company records.
- [`test` · L425](../ui/src/lib/listFilters.js#L425) Match a record against “Record type”.
- [`portalEventFilters` · L432](../ui/src/lib/listFilters.js#L432) Filter company events.
- [`test` · L437](../ui/src/lib/listFilters.js#L437) Match a record against the selected filter value. `event.everyone || option.test(event)`
- [`colleagueFilters` · L443](../ui/src/lib/listFilters.js#L443) Filter colleagues.
- [`linkFilters` · L450](../ui/src/lib/listFilters.js#L450) Filter shared documents.
- [`test` · L453](../ui/src/lib/listFilters.js#L453) Match a record against “Invoice”.
- [`test` · L454](../ui/src/lib/listFilters.js#L454) Match a record against “Receipt”.
- [`subscriberFilters` · L460](../ui/src/lib/listFilters.js#L460) Filter Telegram subscribers.
- [`test` · L463](../ui/src/lib/listFilters.js#L463) Match a record against “Subscribed”.
- [`test` · L464](../ui/src/lib/listFilters.js#L464) Match a record against “Unsubscribed”.
- [`test` · L467](../ui/src/lib/listFilters.js#L467) Match a record against “Linked to a contact”.
- [`test` · L468](../ui/src/lib/listFilters.js#L468) Match a record against “Not linked”.
- [`draftFilters` · L473](../ui/src/lib/listFilters.js#L473) Filter draft invoices.

### ui/src/lib/money.js

- [`formatMoney` · L3](../ui/src/lib/money.js#L3) Format currency.
- [`toCents` · L6](../ui/src/lib/money.js#L6) Convert money into whole cents.
- [`fromCents` · L7](../ui/src/lib/money.js#L7) Convert cents to display units.
- [`validAmount` · L10](../ui/src/lib/money.js#L10) Check an amount for valid precision and range.

### ui/src/lib/paymentPlan.js

- [`paymentPlan` · L3](../ui/src/lib/paymentPlan.js#L3) Preview how a payment covers outstanding invoice lines.

### ui/src/lib/portalRecords.js

- [`isSubmitted` · L4](../ui/src/lib/portalRecords.js#L4) Identify an upload awaiting review.
- [`needsUpload` · L5](../ui/src/lib/portalRecords.js#L5) Identify a document needing a file.
- [`portalServiceLink` · L10](../ui/src/lib/portalRecords.js#L10) Link to a service in the portal.
- [`portalEvents` · L12](../ui/src/lib/portalRecords.js#L12) Assemble a company calendar.
- [`add` · L14](../ui/src/lib/portalRecords.js#L14) Insert a dated event.
- [`upcomingPortalEvents` · L68](../ui/src/lib/portalRecords.js#L68) Limit events to upcoming dates.

### ui/src/lib/projectStorage.js

- [`readProjectStorage` · L2](../ui/src/lib/projectStorage.js#L2) Read browser storage with support for earlier project keys.

### ui/src/lib/receivables.js

- [`daysPastDue` · L5](../ui/src/lib/receivables.js#L5) Calculate overdue days for an invoice.
- [`clientsToCollect` · L15](../ui/src/lib/receivables.js#L15) Group open invoices and unbilled work by company.
- [`row` · L17](../ui/src/lib/receivables.js#L17) Initialize or retrieve one company’s totals.
- [`openInvoicesOf` · L47](../ui/src/lib/receivables.js#L47) Find a company’s unpaid invoices in due order.
- [`key` · L48](../ui/src/lib/receivables.js#L48) Sort undated invoices after dated ones.
- [`combinedPlan` · L55](../ui/src/lib/receivables.js#L55) Preview allocation across invoices.

### ui/src/lib/richText.js

- [`isRich` · L18](../ui/src/lib/richText.js#L18) Detect formatted message text.
- [`safeHref` · L20](../ui/src/lib/richText.js#L20) Restrict link destinations to supported forms.
- [`matchLink` · L26](../ui/src/lib/richText.js#L26) Recognize a link.
- [`parseInline` · L40](../ui/src/lib/richText.js#L40) Parse inline emphasis, links and code.
- [`top` · L44](../ui/src/lib/richText.js#L44) Inspect the current parse level.
- [`flush` · L45](../ui/src/lib/richText.js#L45) Commit accumulated text.
- [`classify` · L125](../ui/src/lib/richText.js#L125) Recognize block types.
- [`parseBlocks` · L133](../ui/src/lib/richText.js#L133) Parse paragraphs, lists and quotes.
- [`parseRich` · L160](../ui/src/lib/richText.js#L160) Read stored message markup.
- [`inlineText` · L165](../ui/src/lib/richText.js#L165) Extract readable inline text.
- [`blocksText` · L173](../ui/src/lib/richText.js#L173) Flatten blocks to text.
- [`plainText` · L183](../ui/src/lib/richText.js#L183) Make a plain preview.
- [`escapeHtml` · L191](../ui/src/lib/richText.js#L191) Escape HTML characters.
- [`inlineHtml` · L197](../ui/src/lib/richText.js#L197) Render inline editor markup.
- [`lineHtml` · L208](../ui/src/lib/richText.js#L208) Render an editable line.
- [`blocksHtml` · L210](../ui/src/lib/richText.js#L210) Render editable blocks.
- [`toEditorHtml` · L225](../ui/src/lib/richText.js#L225) Prepare the editor’s initial HTML.
- [`escapeText` · L233](../ui/src/lib/richText.js#L233) Escape stored message syntax.
- [`encodeHref` · L234](../ui/src/lib/richText.js#L234) Encode a hyperlink destination.
- [`escapeLineStart` · L236](../ui/src/lib/richText.js#L236) Prevent unintended line formatting.
- [`elementMarks` · L241](../ui/src/lib/richText.js#L241) Read formatting from an editor element.
- [`clearedMarks` · L260](../ui/src/lib/richText.js#L260) Remove reset styles.
- [`wrapMark` · L270](../ui/src/lib/richText.js#L270) Wrap a text run with formatting.
- [`serializeInline` · L274](../ui/src/lib/richText.js#L274) Encode inline editor nodes.
- [`isBlock` · L300](../ui/src/lib/richText.js#L300) Recognize block elements.
- [`oneLine` · L302](../ui/src/lib/richText.js#L302) Serialize a single line.
- [`serializeBlocks` · L304](../ui/src/lib/richText.js#L304) Encode a set of editor blocks.
- [`flush` · L306](../ui/src/lib/richText.js#L306) Commit the current block.
- [`serializeEditor` · L352](../ui/src/lib/richText.js#L352) Convert an edited message to its stored form.

### ui/src/lib/signature.js

- [`signatureReady` · L5](../ui/src/lib/signature.js#L5) Check whether a signature can be submitted.
- [`signatureRequest` · L8](../ui/src/lib/signature.js#L8) Build the signing payload.

### ui/src/lib/signinPicks.js

- [`language` · L9](../ui/src/lib/signinPicks.js#L9) Validate a language choice.
- [`theme` · L10](../ui/src/lib/signinPicks.js#L10) Validate an appearance choice.
- [`read` · L13](../ui/src/lib/signinPicks.js#L13) Load pending sign-in preferences.
- [`addSigninPick` · L22](../ui/src/lib/signinPicks.js#L22) Remember one change made before login.
- [`takeSigninPicks` · L26](../ui/src/lib/signinPicks.js#L26) Consume preferences after sign-in.

### ui/src/lib/spreadsheet.js

- [`crc32` · L31](../ui/src/lib/spreadsheet.js#L31) Calculate a ZIP checksum.
- [`deflate` · L37](../ui/src/lib/spreadsheet.js#L37) Compress a workbook part.
- [`zip` · L47](../ui/src/lib/spreadsheet.js#L47) Package workbook parts.
- [`xmlText` · L100](../ui/src/lib/spreadsheet.js#L100) Escape XML cell text.
- [`columnName` · L105](../ui/src/lib/spreadsheet.js#L105) Convert a column index to Excel letters.
- [`excelDay` · L112](../ui/src/lib/spreadsheet.js#L112) Convert a day to an Excel serial.
- [`cellXml` · L120](../ui/src/lib/spreadsheet.js#L120) Encode a typed cell.
- [`sheetXml` · L134](../ui/src/lib/spreadsheet.js#L134) Produce a worksheet XML document.
- [`sheetName` · L177](../ui/src/lib/spreadsheet.js#L177) Normalize the worksheet name.
- [`xlsxBlob` · L183](../ui/src/lib/spreadsheet.js#L183) Generate a downloadable workbook.
- [`csvCell` · L220](../ui/src/lib/spreadsheet.js#L220) Quote a value for CSV.
- [`csvBlob` · L230](../ui/src/lib/spreadsheet.js#L230) Produce a UTF-8 CSV document.
- [`downloadBlob` · L236](../ui/src/lib/spreadsheet.js#L236) Start the browser download.
- [`zipEntries` · L251](../ui/src/lib/spreadsheet.js#L251) Index entries in an uploaded ZIP.
- [`inflate` · L280](../ui/src/lib/spreadsheet.js#L280) Decompress a workbook part.
- [`parseXml` · L318](../ui/src/lib/spreadsheet.js#L318) Read spreadsheet XML.
- [`elements` · L326](../ui/src/lib/spreadsheet.js#L326) Find matching XML nodes.
- [`child` · L327](../ui/src/lib/spreadsheet.js#L327) Read one child node.
- [`runText` · L329](../ui/src/lib/spreadsheet.js#L329) Join text runs.
- [`resolvePath` · L331](../ui/src/lib/spreadsheet.js#L331) Resolve workbook component paths.
- [`relationships` · L341](../ui/src/lib/spreadsheet.js#L341) Read workbook relationships.
- [`isDateCode` · L347](../ui/src/lib/spreadsheet.js#L347) Detect date formatting.
- [`dateStyles` · L352](../ui/src/lib/spreadsheet.js#L352) Index styles containing dates.
- [`dayKey` · L364](../ui/src/lib/spreadsheet.js#L364) Convert spreadsheet dates into calendar keys.
- [`numberText` · L370](../ui/src/lib/spreadsheet.js#L370) Preserve a number as text.
- [`columnIndex` · L375](../ui/src/lib/spreadsheet.js#L375) Read a cell’s column position.
- [`readXlsx` · L383](../ui/src/lib/spreadsheet.js#L383) Read a spreadsheet workbook.
- [`part` · L386](../ui/src/lib/spreadsheet.js#L386) Read an individual workbook part.
- [`byType` · L401](../ui/src/lib/spreadsheet.js#L401) Find a workbook relationship by type.
- [`decodeText` · L442](../ui/src/lib/spreadsheet.js#L442) Decode uploaded text.
- [`delimiterOf` · L453](../ui/src/lib/spreadsheet.js#L453) Detect the field separator.
- [`readCsv` · L465](../ui/src/lib/spreadsheet.js#L465) Parse quoted and separated rows.
- [`readSpreadsheet` · L510](../ui/src/lib/spreadsheet.js#L510) Choose the Excel or CSV reader.

### ui/src/lib/telegramWebApp.js

- [`readHash` · L10](../ui/src/lib/telegramWebApp.js#L10) Read launch parameters from the URL fragment.
- [`stored` · L17](../ui/src/lib/telegramWebApp.js#L17) Read saved launch context.
- [`captureLaunch` · L29](../ui/src/lib/telegramWebApp.js#L29) Keep Telegram launch data during navigation.
- [`isTelegramApp` · L44](../ui/src/lib/telegramWebApp.js#L44) Check whether the app runs inside Telegram.
- [`postEvent` · L48](../ui/src/lib/telegramWebApp.js#L48) Notify the Telegram host.
- [`receive` · L61](../ui/src/lib/telegramWebApp.js#L61) Handle a Telegram event.
- [`onTelegramEvent` · L81](../ui/src/lib/telegramWebApp.js#L81) Register a host event listener.
- [`setBackButton` · L87](../ui/src/lib/telegramWebApp.js#L87) Control the native back button.
- [`matchTheme` · L94](../ui/src/lib/telegramWebApp.js#L94) Match Telegram colors to Helot.
- [`announceReady` · L108](../ui/src/lib/telegramWebApp.js#L108) Tell the host the interface is ready.

### ui/src/lib/theme.js

- [`subscribe` · L13](../ui/src/lib/theme.js#L13) Watch local theme changes.
- [`notify` · L17](../ui/src/lib/theme.js#L17) Refresh theme subscribers.
- [`storedTheme` · L25](../ui/src/lib/theme.js#L25) Read the saved theme.
- [`useStoredTheme` · L27](../ui/src/lib/theme.js#L27) Subscribe to the stored preference.
- [`rememberTheme` · L29](../ui/src/lib/theme.js#L29) Persist the theme locally.
- [`announce` · L37](../ui/src/lib/theme.js#L37) Announce an appearance change.
- [`useThemeChoice` · L43](../ui/src/lib/theme.js#L43) Resolve the current preference.
- [`chooseTheme` · L46](../ui/src/lib/theme.js#L46) Apply a theme immediately and revert a failed save.
- [`darkScheme` · L55](../ui/src/lib/theme.js#L55) Read the system dark mode preference.
- [`resolveTheme` · L56](../ui/src/lib/theme.js#L56) Resolve system mode to light or dark.
- [`paintTheme` · L60](../ui/src/lib/theme.js#L60) Apply the palette to the document.
- [`swap` · L64](../ui/src/lib/theme.js#L64) Switch colors.
- [`settle` · L66](../ui/src/lib/theme.js#L66) Finish the transition.

### ui/src/lib/uploadProgress.js

- [`publish` · L19](../ui/src/lib/uploadProgress.js#L19) Notify upload listeners.
- [`subscribe` · L24](../ui/src/lib/uploadProgress.js#L24) Subscribe to upload progress.
- [`startUpload` · L32](../ui/src/lib/uploadProgress.js#L32) Track a new upload.
- [`step` · L38](../ui/src/lib/uploadProgress.js#L38) Record transfer progress.
- [`percent` · L43](../ui/src/lib/uploadProgress.js#L43) Calculate percent transferred.
- [`end` · L53](../ui/src/lib/uploadProgress.js#L53) Finish the current upload.
- [`useUploadSpot` · L66](../ui/src/lib/uploadProgress.js#L66) Bind progress to its visible location.
- [`useUnspottedUpload` · L82](../ui/src/lib/uploadProgress.js#L82) Find uploads that lack a visible progress area.

### ui/src/lib/useConsultationUpdate.js

- [`useConsultationUpdate` · L12](../ui/src/lib/useConsultationUpdate.js#L12) Manage a booking update and its delivery state.
- [`edit` · L44](../ui/src/lib/useConsultationUpdate.js#L44) Edit notification details.
- [`receive` · L48](../ui/src/lib/useConsultationUpdate.js#L48) Handle an API result.
- [`send` · L57](../ui/src/lib/useConsultationUpdate.js#L57) Send the prepared update.
- [`checkStatus` · L80](../ui/src/lib/useConsultationUpdate.js#L80) Check delivery without resending.

### ui/src/lib/useListFilters.js

- [`withoutParams` · L5](../ui/src/lib/useListFilters.js#L5) Remove selected URL parameters.
- [`useListFilters` · L15](../ui/src/lib/useListFilters.js#L15) Coordinate search, filters and pagination.
- [`name` · L21](../ui/src/lib/useListFilters.js#L21) Scope a query parameter.
- [`picked` · L26](../ui/src/lib/useListFilters.js#L26) Read the current choice.
- [`write` · L30](../ui/src/lib/useListFilters.js#L30) Synchronize controls with the URL.
- [`change` · L31](../ui/src/lib/useListFilters.js#L31) Apply a new filter state.
- [`set` · L39](../ui/src/lib/useListFilters.js#L39) Set a filter value.
- [`setSearch` · L46](../ui/src/lib/useListFilters.js#L46) Update the search term.
- [`clear` · L49](../ui/src/lib/useListFilters.js#L49) Reset search and filters.
- [`setPage` · L51](../ui/src/lib/useListFilters.js#L51) Switch result pages.
- [`matches` · L53](../ui/src/lib/useListFilters.js#L53) Check a record against the current criteria.

### ui/src/lib/useNow.js

- [`useNow` · L4](../ui/src/lib/useNow.js#L4) Refresh the current time for time-sensitive views.

### ui/src/lib/useWorkspaceData.js

- [`clearWorkspaceCache` · L7](../ui/src/lib/useWorkspaceData.js#L7) Discard cached data at session changes.
- [`useWorkspaceData` · L14](../ui/src/lib/useWorkspaceData.js#L14) Load a resource and refresh its cached response.
- [`back` · L39](../ui/src/lib/useWorkspaceData.js#L39) Refresh on returning to the tab.
- [`reload` · L54](../ui/src/lib/useWorkspaceData.js#L54) Request another fetch.

### ui/src/lib/workspaceApi.js

- [`lockChanges` · L7](../ui/src/lib/workspaceApi.js#L7) Lock or unlock changes during connectivity loss.
- [`assertChangesAllowed` · L10](../ui/src/lib/workspaceApi.js#L10) Block writes while disconnected.
- [`checkHealth` · L19](../ui/src/lib/workspaceApi.js#L19) Probe the API health endpoint.
- [`requestWorkspace` · L39](../ui/src/lib/workspaceApi.js#L39) Send an API request and parse the JSON result.
- [`requestFile` · L60](../ui/src/lib/workspaceApi.js#L60) Fetch a downloadable response and report errors.

### ui/src/locales/LanguageProvider.jsx

- [`LanguageProvider` · L9](../ui/src/locales/LanguageProvider.jsx#L9) Supply the active language, translation and date helpers.
- [`apply` · L39](../ui/src/locales/LanguageProvider.jsx#L39) Apply a new language.
- [`value` · L47](../ui/src/locales/LanguageProvider.jsx#L47) Build the language context.
- [`formatDate` · L52](../ui/src/locales/LanguageProvider.jsx#L52) Format a date for this language.
- [`formatDateTime` · L53](../ui/src/locales/LanguageProvider.jsx#L53) Format a timestamp for this language.

### ui/src/locales/LanguageSelect.jsx

- [`LanguageSelect` · L4](../ui/src/locales/LanguageSelect.jsx#L4) Show the available interface languages.

### ui/src/locales/language.js

- [`km` · L13](../ui/src/locales/language.js#L13) Load Khmer translations.
- [`zh-CN` · L13](../ui/src/locales/language.js#L13) Load Simplified Chinese translations.
- [`languageReady` · L17](../ui/src/locales/language.js#L17) Check whether translations are ready.
- [`loadLanguage` · L21](../ui/src/locales/language.js#L21) Fetch the requested language.
- [`useLanguageReady` · L31](../ui/src/locales/language.js#L31) Track dictionary availability.
- [`preferredLanguage` · L41](../ui/src/locales/language.js#L41) Read a preferred language.
- [`subscribeLanguage` · L60](../ui/src/locales/language.js#L60) Watch language changes.
- [`announceLanguage` · L64](../ui/src/locales/language.js#L64) Notify language listeners.
- [`currentBrowserLanguage` · L65](../ui/src/locales/language.js#L65) Read the browser language selection.
- [`currentLanguageChoice` · L66](../ui/src/locales/language.js#L66) Read the current language preference.
- [`useBrowserLanguage` · L68](../ui/src/locales/language.js#L68) Track browser language updates.
- [`useLanguageChoice` · L69](../ui/src/locales/language.js#L69) Track the selected language.
- [`rememberLanguage` · L71](../ui/src/locales/language.js#L71) Persist the browser choice.
- [`chooseLanguage` · L80](../ui/src/locales/language.js#L80) Switch the interface language.
- [`englishCounts` · L104](../ui/src/locales/language.js#L104) Handle English count labels.
- [`translator` · L113](../ui/src/locales/language.js#L113) Interpolate localized labels and numbered values.
- [`localizedDate` · L127](../ui/src/locales/language.js#L127) Format a calendar date.
- [`localizedDateTime` · L139](../ui/src/locales/language.js#L139) Format a date and time.
- [`useLanguage` · L147](../ui/src/locales/language.js#L147) Read the language context.

### ui/src/pages/AccessPage.jsx

- [`Wordmark` · L33](../ui/src/pages/AccessPage.jsx#L33) Render the Helot name.
- [`FieldLabel` · L45](../ui/src/pages/AccessPage.jsx#L45) Display form field labels.
- [`CompanyTypeField` · L51](../ui/src/pages/AccessPage.jsx#L51) Choose a company type or enter another.
- [`AccessPage` · L76](../ui/src/pages/AccessPage.jsx#L76) Handle login, invitation activation and public bookings.
- [`keepPicks` · L90](../ui/src/pages/AccessPage.jsx#L90) Preserve preferences selected before login.
- [`submit` · L98](../ui/src/pages/AccessPage.jsx#L98) Submit the current entry form.

### ui/src/pages/ArchivePage.jsx

- [`recordLink` · L16](../ui/src/pages/ArchivePage.jsx#L16) Link a history entry to its source.
- [`ActivityHistory` · L18](../ui/src/pages/ArchivePage.jsx#L18) Show and search recorded activity.
- [`loadMore` · L30](../ui/src/pages/ArchivePage.jsx#L30) Fetch older activity entries.
- [`ArchivedRecords` · L79](../ui/src/pages/ArchivePage.jsx#L79) Combine finished records across modules.
- [`ArchivePage` · L173](../ui/src/pages/ArchivePage.jsx#L173) Switch between historical views.

### ui/src/pages/BillingPage.jsx

- [`cents` · L31](../ui/src/pages/BillingPage.jsx#L31) Display cents as currency.
- [`amountCell` · L32](../ui/src/pages/BillingPage.jsx#L32) Show an amount in a billing cell.
- [`OpenInvoices` · L38](../ui/src/pages/BillingPage.jsx#L38) Expand unpaid invoice details.
- [`ClientsToCollect` · L85](../ui/src/pages/BillingPage.jsx#L85) Summarize each client’s unpaid and unbilled amounts.
- [`toggle` · L89](../ui/src/pages/BillingPage.jsx#L89) Expand or collapse a client.
- [`InvoiceList` · L206](../ui/src/pages/BillingPage.jsx#L206) Show issued bills and payment controls.
- [`ReceiptList` · L277](../ui/src/pages/BillingPage.jsx#L277) Show recorded payments as receipts.
- [`BillingPage` · L344](../ui/src/pages/BillingPage.jsx#L344) Coordinate collections, invoices, receipts and drafts.
- [`setTab` · L350](../ui/src/pages/BillingPage.jsx#L350) Switch the billing list.
- [`rows` · L363](../ui/src/pages/BillingPage.jsx#L363) Group collections by client.
- [`kpis` · L364](../ui/src/pages/BillingPage.jsx#L364) Calculate billing totals.
- [`sum` · L365](../ui/src/pages/BillingPage.jsx#L365) Accumulate monetary values.

### ui/src/pages/CalendarPage.jsx

- [`recordLink` · L33](../ui/src/pages/CalendarPage.jsx#L33) Link a calendar item to its source.
- [`utcDate` · L34](../ui/src/pages/CalendarPage.jsx#L34) Construct a calendar day without a time-zone shift.
- [`monthGrid` · L36](../ui/src/pages/CalendarPage.jsx#L36) Build the month and adjacent cells.
- [`CalendarPage` · L49](../ui/src/pages/CalendarPage.jsx#L49) Combine staff work and government dates.
- [`formats` · L66](../ui/src/pages/CalendarPage.jsx#L66) Prepare localized date displays.
- [`shiftMonth` · L153](../ui/src/pages/CalendarPage.jsx#L153) Move to another month.
- [`pick` · L159](../ui/src/pages/CalendarPage.jsx#L159) Choose a date.
- [`goToToday` · L164](../ui/src/pages/CalendarPage.jsx#L164) Return to the current day.
- [`date` · L169](../ui/src/pages/CalendarPage.jsx#L169) Convert a date key for presentation.

### ui/src/pages/CampaignsPage.jsx

- [`options` · L23](../ui/src/pages/CampaignsPage.jsx#L23) Build filter choices.
- [`All channels` · L27](../ui/src/pages/CampaignsPage.jsx#L27) Allow every contact.
- [`Has email` · L28](../ui/src/pages/CampaignsPage.jsx#L28) Require an email address.
- [`Has phone` · L29](../ui/src/pages/CampaignsPage.jsx#L29) Require a phone number.
- [`Has Telegram username` · L30](../ui/src/pages/CampaignsPage.jsx#L30) Require a Telegram username.
- [`Started the Telegram bot` · L31](../ui/src/pages/CampaignsPage.jsx#L31) Require a connected Telegram account.
- [`Not started the Telegram bot` · L32](../ui/src/pages/CampaignsPage.jsx#L32) Find contacts who have not started the bot.
- [`CampaignEditor` · L35](../ui/src/pages/CampaignsPage.jsx#L35) Create a draft and select recipients.
- [`destination` · L49](../ui/src/pages/CampaignsPage.jsx#L49) Find the contact address for the channel.
- [`setField` · L62](../ui/src/pages/CampaignsPage.jsx#L62) Edit the campaign form.
- [`toggleShown` · L64](../ui/src/pages/CampaignsPage.jsx#L64) Select or clear the filtered audience.
- [`toggleContact` · L73](../ui/src/pages/CampaignsPage.jsx#L73) Toggle one recipient.
- [`submit` · L80](../ui/src/pages/CampaignsPage.jsx#L80) Validate and save the draft.
- [`telegramRecipientLink` · L162](../ui/src/pages/CampaignsPage.jsx#L162) Build a Telegram recipient link.
- [`RecipientDestination` · L168](../ui/src/pages/CampaignsPage.jsx#L168) Display the selected contact channel.
- [`CampaignDetail` · L175](../ui/src/pages/CampaignsPage.jsx#L175) Show the audience, outcomes, history and actions.
- [`CampaignsPage` · L287](../ui/src/pages/CampaignsPage.jsx#L287) Manage the campaign list and details.
- [`campaignParams` · L325](../ui/src/pages/CampaignsPage.jsx#L325) Prepare campaign URL state.
- [`campaignLink` · L332](../ui/src/pages/CampaignsPage.jsx#L332) Link to a specific campaign.
- [`updateFilter` · L337](../ui/src/pages/CampaignsPage.jsx#L337) Change the visible audience or campaign filter.
- [`removeCampaign` · L345](../ui/src/pages/CampaignsPage.jsx#L345) Soft-delete the campaign.
- [`save` · L357](../ui/src/pages/CampaignsPage.jsx#L357) Save draft data.
- [`change` · L365](../ui/src/pages/CampaignsPage.jsx#L365) Apply a campaign action.
- [`copyInvite` · L379](../ui/src/pages/CampaignsPage.jsx#L379) Copy a bot invitation.
- [`sendCampaign` · L394](../ui/src/pages/CampaignsPage.jsx#L394) Request delivery to campaign recipients.

### ui/src/pages/ClientDetailPage.jsx

- [`filters` · L42](../ui/src/pages/ClientDetailPage.jsx#L42) Build service filters.
- [`texts` · L43](../ui/src/pages/ClientDetailPage.jsx#L43) Collect searchable service fields.
- [`filters` · L46](../ui/src/pages/ClientDetailPage.jsx#L46) Build document filters.
- [`texts` · L47](../ui/src/pages/ClientDetailPage.jsx#L47) Collect searchable document fields.
- [`filters` · L51](../ui/src/pages/ClientDetailPage.jsx#L51) Build task filters.
- [`texts` · L52](../ui/src/pages/ClientDetailPage.jsx#L52) Collect searchable task fields.
- [`filters` · L55](../ui/src/pages/ClientDetailPage.jsx#L55) Build interaction filters.
- [`texts` · L56](../ui/src/pages/ClientDetailPage.jsx#L56) Collect searchable note fields.
- [`filters` · L59](../ui/src/pages/ClientDetailPage.jsx#L59) Build billing filters.
- [`texts` · L60](../ui/src/pages/ClientDetailPage.jsx#L60) Collect searchable invoice fields.
- [`ClientDetailPage` · L64](../ui/src/pages/ClientDetailPage.jsx#L64) Show the permitted tabs for one company.
- [`backToList` · L89](../ui/src/pages/ClientDetailPage.jsx#L89) Return to the client directory.
- [`setActiveTab` · L94](../ui/src/pages/ClientDetailPage.jsx#L94) Open another company tab.
- [`clientData` · L98](../ui/src/pages/ClientDetailPage.jsx#L98) Assemble the company’s related records and totals.

### ui/src/pages/ClientProfileRequest.jsx

- [`ClientProfileRequest` · L9](../ui/src/pages/ClientProfileRequest.jsx#L9) Compare proposed legal changes with current values.
- [`decline` · L17](../ui/src/pages/ClientProfileRequest.jsx#L17) Reject the pending change.

### ui/src/pages/ClientUsersTab.jsx

- [`initials` · L14](../ui/src/pages/ClientUsersTab.jsx#L14) Produce fallback initials.
- [`ClientUsersTab` · L19](../ui/src/pages/ClientUsersTab.jsx#L19) Show the company’s contacts, logins and primary person controls.
- [`lastSignIn` · L41](../ui/src/pages/ClientUsersTab.jsx#L41) Format the latest account sign-in.

### ui/src/pages/ClientsPage.jsx

- [`ClientsPage` · L22](../ui/src/pages/ClientsPage.jsx#L22) Display and filter the client directory.
- [`openClient` · L34](../ui/src/pages/ClientsPage.jsx#L34) Open a company’s full record.

### ui/src/pages/CommunicationsPage.jsx

- [`CommunicationsPage` · L26](../ui/src/pages/CommunicationsPage.jsx#L26) Switch conversation channels and the interaction log.
- [`InteractionLog` · L71](../ui/src/pages/CommunicationsPage.jsx#L71) List calls, meeting notes and reminders.
- [`closeInteraction` · L78](../ui/src/pages/CommunicationsPage.jsx#L78) Close the selected note.
- [`kpis` · L87](../ui/src/pages/CommunicationsPage.jsx#L87) Summarize upcoming and overdue commitments.
- [`followUpSchedule` · L103](../ui/src/pages/CommunicationsPage.jsx#L103) Order outstanding follow-ups by date.
- [`getDatePillStyle` · L109](../ui/src/pages/CommunicationsPage.jsx#L109) Style a follow-up date by urgency.

### ui/src/pages/ContactMessageComposer.jsx

- [`newRequest` · L11](../ui/src/pages/ContactMessageComposer.jsx#L11) Identify an outgoing attempt.
- [`ContactMessageComposer` · L13](../ui/src/pages/ContactMessageComposer.jsx#L13) Compose a direct email or Telegram message.
- [`receive` · L31](../ui/src/pages/ContactMessageComposer.jsx#L31) Apply the returned delivery status.
- [`submit` · L41](../ui/src/pages/ContactMessageComposer.jsx#L41) Send the contact message.
- [`checkStatus` · L62](../ui/src/pages/ContactMessageComposer.jsx#L62) Check an uncertain send.
- [`startAnother` · L81](../ui/src/pages/ContactMessageComposer.jsx#L81) Reset for a new message.

### ui/src/pages/ContactsPage.jsx

- [`ContactChannels` · L33](../ui/src/pages/ContactsPage.jsx#L33) Offer reachable channels for a person.
- [`ContactForm` · L67](../ui/src/pages/ContactsPage.jsx#L67) Collect contact and company details.
- [`setField` · L81](../ui/src/pages/ContactsPage.jsx#L81) Update a contact field.
- [`submit` · L83](../ui/src/pages/ContactsPage.jsx#L83) Validate and submit the form.
- [`ContactsPage` · L150](../ui/src/pages/ContactsPage.jsx#L150) Search contacts and manage active or archived people.
- [`save` · L170](../ui/src/pages/ContactsPage.jsx#L170) Create or update the contact.
- [`remove` · L177](../ui/src/pages/ContactsPage.jsx#L177) Soft-delete an eligible contact.
- [`archive` · L189](../ui/src/pages/ContactsPage.jsx#L189) Archive or restore a contact.

### ui/src/pages/DocumentsPage.jsx

- [`DocumentsPage` · L30](../ui/src/pages/DocumentsPage.jsx#L30) Review client document requests and attachments.
- [`closeDocument` · L38](../ui/src/pages/DocumentsPage.jsx#L38) Dismiss document details.
- [`kpis` · L43](../ui/src/pages/DocumentsPage.jsx#L43) Count checklist and review states.

### ui/src/pages/DraftInvoices.jsx

- [`ReviewDraft` · L19](../ui/src/pages/DraftInvoices.jsx#L19) Validate a saved draft before issue or removal.
- [`DraftInvoices` · L71](../ui/src/pages/DraftInvoices.jsx#L71) Show draft invoices still awaiting review.

### ui/src/pages/EmailConnectionSettings.jsx

- [`EmailConnectionSettings` · L26](../ui/src/pages/EmailConnectionSettings.jsx#L26) Load email delivery configuration.
- [`EmailForm` · L39](../ui/src/pages/EmailConnectionSettings.jsx#L39) Edit and test the SMTP connection.
- [`valuesFrom` · L41](../ui/src/pages/EmailConnectionSettings.jsx#L41) Initialize fields from the server.
- [`update` · L50](../ui/src/pages/EmailConnectionSettings.jsx#L50) Change a connection field.

### ui/src/pages/FilesPage.jsx

- [`FilesPage` · L8](../ui/src/pages/FilesPage.jsx#L8) Host the staff file browser.
- [`open` · L13](../ui/src/pages/FilesPage.jsx#L13) Navigate to a selected place or folder.

### ui/src/pages/OverviewPage.jsx

- [`recordLink` · L15](../ui/src/pages/OverviewPage.jsx#L15) Deep-link to a CRM record.
- [`dayOf` · L16](../ui/src/pages/OverviewPage.jsx#L16) Extract a day from a dated item.
- [`OverviewPage` · L25](../ui/src/pages/OverviewPage.jsx#L25) Summarize outstanding work for this staff member.
- [`todos` · L37](../ui/src/pages/OverviewPage.jsx#L37) Assemble prioritized work items.
- [`agenda` · L155](../ui/src/pages/OverviewPage.jsx#L155) Collect upcoming commitments.
- [`inRange` · L157](../ui/src/pages/OverviewPage.jsx#L157) Check the dashboard date range.
- [`countOverdue` · L206](../ui/src/pages/OverviewPage.jsx#L206) Count overdue work.
- [`overdueNote` · L207](../ui/src/pages/OverviewPage.jsx#L207) Explain overdue totals.

### ui/src/pages/ReportsPage.jsx

- [`ReportsPage` · L17](../ui/src/pages/ReportsPage.jsx#L17) Assemble the role-specific analytics page.
- [`summary` · L33](../ui/src/pages/ReportsPage.jsx#L33) Calculate the selected metrics.
- [`inPeriod` · L35](../ui/src/pages/ReportsPage.jsx#L35) Check a date against the chosen range.
- [`recordedInPeriod` · L39](../ui/src/pages/ReportsPage.jsx#L39) Check a record’s date.
- [`matchesService` · L47](../ui/src/pages/ReportsPage.jsx#L47) Apply service restrictions.
- [`handleExportReport` · L101](../ui/src/pages/ReportsPage.jsx#L101) Export the report summary.

### ui/src/pages/ReservationsPage.jsx

- [`LastUpdate` · L30](../ui/src/pages/ReservationsPage.jsx#L30) Show the latest booking notification.
- [`ReservationForm` · L42](../ui/src/pages/ReservationsPage.jsx#L42) Edit a consultation, schedule and optional client update.
- [`close` · L64](../ui/src/pages/ReservationsPage.jsx#L64) Dismiss the editor.
- [`sent` · L75](../ui/src/pages/ReservationsPage.jsx#L75) Handle a confirmed send.
- [`submit` · L81](../ui/src/pages/ReservationsPage.jsx#L81) Save booking changes and optional notification.
- [`ReservationsPage` · L176](../ui/src/pages/ReservationsPage.jsx#L176) Filter bookings and open a selected request.
- [`close` · L190](../ui/src/pages/ReservationsPage.jsx#L190) Close the selected booking.

### ui/src/pages/ServiceUnavailablePage.jsx

- [`clock` · L21](../ui/src/pages/ServiceUnavailablePage.jsx#L21) Format a connection check time.
- [`ServiceUnavailablePage` · L25](../ui/src/pages/ServiceUnavailablePage.jsx#L25) Describe the outage and provide retry controls.
- [`describe` · L38](../ui/src/pages/ServiceUnavailablePage.jsx#L38) Explain a recorded failure.
- [`duration` · L43](../ui/src/pages/ServiceUnavailablePage.jsx#L43) Format elapsed time.
- [`copyLog` · L48](../ui/src/pages/ServiceUnavailablePage.jsx#L48) Copy the connection history.

### ui/src/pages/ServicesPage.jsx

- [`ServiceCatalogModal` · L26](../ui/src/pages/ServicesPage.jsx#L26) Manage reusable service types.
- [`DeclineRequestModal` · L54](../ui/src/pages/ServicesPage.jsx#L54) Collect a reason to reject a request.
- [`submit` · L58](../ui/src/pages/ServicesPage.jsx#L58) Submit the rejection.
- [`ServiceRequestsPanel` · L80](../ui/src/pages/ServicesPage.jsx#L80) Review incoming service requests.
- [`OwnerNames` · L115](../ui/src/pages/ServicesPage.jsx#L115) Show agents assigned to an engagement.
- [`ServicesPage` · L124](../ui/src/pages/ServicesPage.jsx#L124) List contracts and open progress tools.
- [`kpis` · L146](../ui/src/pages/ServicesPage.jsx#L146) Count service states.
- [`closeProgress` · L161](../ui/src/pages/ServicesPage.jsx#L161) Close the milestone dialog.

### ui/src/pages/SettingsPage.jsx

- [`ProfilePicture` · L36](../ui/src/pages/SettingsPage.jsx#L36) Edit a profile picture.
- [`upload` · L42](../ui/src/pages/SettingsPage.jsx#L42) Save the selected photo.
- [`ProfileForm` · L66](../ui/src/pages/SettingsPage.jsx#L66) Edit account and address details.
- [`fieldProps` · L77](../ui/src/pages/SettingsPage.jsx#L77) Create field bindings.
- [`onChange` · L79](../ui/src/pages/SettingsPage.jsx#L79) Track profile edits.
- [`profileField` · L81](../ui/src/pages/SettingsPage.jsx#L81) Render a profile input.
- [`submit` · L88](../ui/src/pages/SettingsPage.jsx#L88) Save changed details.
- [`Preferences` · L128](../ui/src/pages/SettingsPage.jsx#L128) Manage appearance and language.
- [`PasswordForm` · L158](../ui/src/pages/SettingsPage.jsx#L158) Collect current and new password data.
- [`submit` · L162](../ui/src/pages/SettingsPage.jsx#L162) Submit a password change.
- [`SettingsPage` · L197](../ui/src/pages/SettingsPage.jsx#L197) Choose the permitted settings sections.

### ui/src/pages/SharedDocumentPage.jsx

- [`SharedDocumentPage` · L27](../ui/src/pages/SharedDocumentPage.jsx#L27) Load a shared document by its token.
- [`back` · L51](../ui/src/pages/SharedDocumentPage.jsx#L51) Return to the previous view.
- [`retry` · L62](../ui/src/pages/SharedDocumentPage.jsx#L62) Retry the document request.
- [`Letterhead` · L86](../ui/src/pages/SharedDocumentPage.jsx#L86) Present issuer branding.
- [`Company` · L102](../ui/src/pages/SharedDocumentPage.jsx#L102) Present company information.
- [`Signature` · L118](../ui/src/pages/SharedDocumentPage.jsx#L118) Show signer details and any later change notice.
- [`DocumentFooter` · L139](../ui/src/pages/SharedDocumentPage.jsx#L139) Show document footer information.
- [`Invoice` · L154](../ui/src/pages/SharedDocumentPage.jsx#L154) Present the shared invoice.
- [`Receipt` · L249](../ui/src/pages/SharedDocumentPage.jsx#L249) Present one payment receipt.
- [`day` · L251](../ui/src/pages/SharedDocumentPage.jsx#L251) Format a document day.

### ui/src/pages/SharedLinkSettings.jsx

- [`DocumentPreview` · L19](../ui/src/pages/SharedLinkSettings.jsx#L19) Preview the content exposed by a link.
- [`SharedLinkSettings` · L27](../ui/src/pages/SharedLinkSettings.jsx#L27) Review active links and edit permitted sharing policy.
- [`save` · L42](../ui/src/pages/SharedLinkSettings.jsx#L42) Save policy changes or revoke a link.

### ui/src/pages/TaskReportPanel.jsx

- [`TaskReportPanel` · L13](../ui/src/pages/TaskReportPanel.jsx#L13) Prepare a client-facing report for a completed task.
- [`share` · L27](../ui/src/pages/TaskReportPanel.jsx#L27) Publish the report and optional attachment.

### ui/src/pages/TasksPage.jsx

- [`savedLimit` · L38](../ui/src/pages/TasksPage.jsx#L38) Read the preferred card count.
- [`byDeadline` · L47](../ui/src/pages/TasksPage.jsx#L47) Sort tasks by due date.
- [`TaskDeadline` · L52](../ui/src/pages/TasksPage.jsx#L52) Present due dates and urgency.
- [`TasksPage` · L80](../ui/src/pages/TasksPage.jsx#L80) Coordinate task board, list and detail views.
- [`tasks` · L86](../ui/src/pages/TasksPage.jsx#L86) Prepare visible work items.
- [`chooseLimit` · L95](../ui/src/pages/TasksPage.jsx#L95) Set cards per column.
- [`toggleColumn` · L100](../ui/src/pages/TasksPage.jsx#L100) Expand or collapse a board column.
- [`closeTask` · L108](../ui/src/pages/TasksPage.jsx#L108) Close task details.
- [`canMove` · L115](../ui/src/pages/TasksPage.jsx#L115) Check assignment rights.
- [`move` · L116](../ui/src/pages/TasksPage.jsx#L116) Change a task’s workflow state.
- [`columnIndex` · L127](../ui/src/pages/TasksPage.jsx#L127) Find a board column.
- [`kpis` · L129](../ui/src/pages/TasksPage.jsx#L129) Calculate task totals.

### ui/src/pages/TelegramAlertSettings.jsx

- [`topics` · L13](../ui/src/pages/TelegramAlertSettings.jsx#L13) List notification topics.
- [`TelegramAlertSettings` · L28](../ui/src/pages/TelegramAlertSettings.jsx#L28) Connect or manage personal Telegram alerts.
- [`run` · L39](../ui/src/pages/TelegramAlertSettings.jsx#L39) Run an alert settings operation.
- [`load` · L51](../ui/src/pages/TelegramAlertSettings.jsx#L51) Read alert preferences.
- [`refresh` · L56](../ui/src/pages/TelegramAlertSettings.jsx#L56) Refresh connection status.

### ui/src/pages/TelegramChat.jsx

- [`Conversation` · L9](../ui/src/pages/TelegramChat.jsx#L9) Display a private Telegram conversation.
- [`send` · L23](../ui/src/pages/TelegramChat.jsx#L23) Send a reply from the bot.
- [`TelegramChat` · L84](../ui/src/pages/TelegramChat.jsx#L84) List and search visible bot conversations.
- [`refresh` · L91](../ui/src/pages/TelegramChat.jsx#L91) Refresh the selected conversation.
- [`poll` · L96](../ui/src/pages/TelegramChat.jsx#L96) Schedule incoming message checks.

### ui/src/pages/TelegramMiniApp.jsx

- [`TelegramMiniApp` · L12](../ui/src/pages/TelegramMiniApp.jsx#L12) Handle CRM access inside Telegram.
- [`openWorkspace` · L27](../ui/src/pages/TelegramMiniApp.jsx#L27) Navigate to the requested allowed destination.
- [`start` · L32](../ui/src/pages/TelegramMiniApp.jsx#L32) Authenticate a Telegram launch.
- [`link` · L56](../ui/src/pages/TelegramMiniApp.jsx#L56) Connect an existing workspace account.

### ui/src/pages/TelegramMiniAppSettings.jsx

- [`TelegramMiniAppSettings` · L10](../ui/src/pages/TelegramMiniAppSettings.jsx#L10) Configure the Telegram app and menu button.
- [`run` · L19](../ui/src/pages/TelegramMiniAppSettings.jsx#L19) Apply a Mini App configuration action.

### ui/src/pages/TelegramSettings.jsx

- [`TelegramSettings` · L10](../ui/src/pages/TelegramSettings.jsx#L10) Manage the bot connection.
- [`submit` · L18](../ui/src/pages/TelegramSettings.jsx#L18) Save the bot configuration.
- [`run` · L35](../ui/src/pages/TelegramSettings.jsx#L35) Run the selected connection command.

### ui/src/pages/TelegramSubscribers.jsx

- [`BotStatus` · L15](../ui/src/pages/TelegramSubscribers.jsx#L15) Display the bot’s connection state.
- [`SubscribersDialog` · L32](../ui/src/pages/TelegramSubscribers.jsx#L32) Review and associate bot subscribers.
- [`run` · L44](../ui/src/pages/TelegramSubscribers.jsx#L44) Run a subscriber management action.
- [`check` · L57](../ui/src/pages/TelegramSubscribers.jsx#L57) Refresh bot status.
- [`link` · L58](../ui/src/pages/TelegramSubscribers.jsx#L58) Associate a Telegram account with a contact.
- [`TelegramSubscribersButton` · L128](../ui/src/pages/TelegramSubscribers.jsx#L128) Open subscriber management.

### ui/src/pages/UsersAccessPage.jsx

- [`isPortalLogin` · L48](../ui/src/pages/UsersAccessPage.jsx#L48) Identify company logins.
- [`UsersAccessPage` · L51](../ui/src/pages/UsersAccessPage.jsx#L51) Manage accounts, roles and assignments.
- [`clientNames` · L54](../ui/src/pages/UsersAccessPage.jsx#L54) Index company names by ID.
- [`staff` · L60](../ui/src/pages/UsersAccessPage.jsx#L60) Collect staff accounts.
- [`portalLogins` · L61](../ui/src/pages/UsersAccessPage.jsx#L61) Collect company accounts.
- [`kpis` · L67](../ui/src/pages/UsersAccessPage.jsx#L67) Count account states.
- [`company` · L76](../ui/src/pages/UsersAccessPage.jsx#L76) Resolve the account’s company.

### ui/src/pages/portal/PortalCalendarPage.jsx

- [`monthGrid` · L30](../ui/src/pages/portal/PortalCalendarPage.jsx#L30) Build the calendar grid.
- [`PortalCalendarPage` · L45](../ui/src/pages/portal/PortalCalendarPage.jsx#L45) Show dates relevant to one company.
- [`formats` · L56](../ui/src/pages/portal/PortalCalendarPage.jsx#L56) Prepare localized dates.
- [`shiftMonth` · L85](../ui/src/pages/portal/PortalCalendarPage.jsx#L85) Move to a different month.
- [`pick` · L90](../ui/src/pages/portal/PortalCalendarPage.jsx#L90) Choose a day.
- [`date` · L95](../ui/src/pages/portal/PortalCalendarPage.jsx#L95) Read a date for display.

### ui/src/pages/portal/PortalChatPage.jsx

- [`PortalChatPage` · L9](../ui/src/pages/portal/PortalChatPage.jsx#L9) Switch company support and private colleague conversations.

### ui/src/pages/portal/PortalColleagues.jsx

- [`inviteUrl` · L15](../ui/src/pages/portal/PortalColleagues.jsx#L15) Build a colleague activation URL.
- [`InvitationLink` · L18](../ui/src/pages/portal/PortalColleagues.jsx#L18) Display an invitation for sharing.
- [`copy` · L21](../ui/src/pages/portal/PortalColleagues.jsx#L21) Copy the invitation.
- [`InviteDialog` · L42](../ui/src/pages/portal/PortalColleagues.jsx#L42) Collect the new colleague’s details.
- [`submit` · L49](../ui/src/pages/portal/PortalColleagues.jsx#L49) Create the company invitation.
- [`PortalColleagues` · L90](../ui/src/pages/portal/PortalColleagues.jsx#L90) Manage company members and administration.
- [`act` · L103](../ui/src/pages/portal/PortalColleagues.jsx#L103) Apply a membership action.
- [`memberPath` · L116](../ui/src/pages/portal/PortalColleagues.jsx#L116) Address a colleague’s membership.
- [`newLink` · L117](../ui/src/pages/portal/PortalColleagues.jsx#L117) Renew a colleague invitation.
- [`turnOn` · L121](../ui/src/pages/portal/PortalColleagues.jsx#L121) Restore login access.
- [`turnOff` · L126](../ui/src/pages/portal/PortalColleagues.jsx#L126) Disable login access.
- [`handOver` · L130](../ui/src/pages/portal/PortalColleagues.jsx#L130) Transfer company administration.
- [`signIn` · L135](../ui/src/pages/portal/PortalColleagues.jsx#L135) Present account access details.
- [`run` · L144](../ui/src/pages/portal/PortalColleagues.jsx#L144) Confirm the administration handover.
- [`run` · L149](../ui/src/pages/portal/PortalColleagues.jsx#L149) Cancel a pending invitation.
- [`run` · L153](../ui/src/pages/portal/PortalColleagues.jsx#L153) Disable the selected account.

### ui/src/pages/portal/PortalCompanyDetails.jsx

- [`PortalCompanyDetails` · L14](../ui/src/pages/portal/PortalCompanyDetails.jsx#L14) Edit company details and check pending review.
- [`submit` · L30](../ui/src/pages/portal/PortalCompanyDetails.jsx#L30) Submit changes according to field type.
- [`field` · L36](../ui/src/pages/portal/PortalCompanyDetails.jsx#L36) Render a company field.

### ui/src/pages/portal/PortalFilesPage.jsx

- [`UploadDate` · L19](../ui/src/pages/portal/PortalFilesPage.jsx#L19) Format an upload timestamp.
- [`PortalFilesPage` · L25](../ui/src/pages/portal/PortalFilesPage.jsx#L25) Combine shared storage and previously sent files.
- [`download` · L34](../ui/src/pages/portal/PortalFilesPage.jsx#L34) Retrieve a file.
- [`remove` · L36](../ui/src/pages/portal/PortalFilesPage.jsx#L36) Remove a permitted upload.

### ui/src/pages/portal/PortalInvoicesPage.jsx

- [`PortalInvoicesPage` · L18](../ui/src/pages/portal/PortalInvoicesPage.jsx#L18) Display company invoices, receipts and preview payments.
- [`setTab` · L25](../ui/src/pages/portal/PortalInvoicesPage.jsx#L25) Switch between invoices and receipts.
- [`texts` · L41](../ui/src/pages/portal/PortalInvoicesPage.jsx#L41) Build searchable invoice fields.
- [`close` · L44](../ui/src/pages/portal/PortalInvoicesPage.jsx#L44) Close the invoice and payment dialog.
- [`open` · L45](../ui/src/pages/portal/PortalInvoicesPage.jsx#L45) Inspect an invoice or start preview payment.
- [`receiptPath` · L52](../ui/src/pages/portal/PortalInvoicesPage.jsx#L52) Address a payment receipt.
- [`pay` · L54](../ui/src/pages/portal/PortalInvoicesPage.jsx#L54) Submit a confirmed simulated payment.

### ui/src/pages/portal/PortalMessagesPage.jsx

- [`mergeMessages` · L25](../ui/src/pages/portal/PortalMessagesPage.jsx#L25) Merge message pages without duplicates.
- [`previewable` · L31](../ui/src/pages/portal/PortalMessagesPage.jsx#L31) Identify previewable attachments.
- [`PickedImage` · L34](../ui/src/pages/portal/PortalMessagesPage.jsx#L34) Show the chosen image before sending.
- [`release` · L37](../ui/src/pages/portal/PortalMessagesPage.jsx#L37) Release the temporary image URL.
- [`AttachedFile` · L44](../ui/src/pages/portal/PortalMessagesPage.jsx#L44) Render a message attachment.
- [`useChatResource` · L60](../ui/src/pages/portal/PortalMessagesPage.jsx#L60) Load and poll a chat resource.
- [`reload` · L67](../ui/src/pages/portal/PortalMessagesPage.jsx#L67) Refresh conversation data.
- [`MessageTime` · L109](../ui/src/pages/portal/PortalMessagesPage.jsx#L109) Format message time.
- [`StartedOn` · L116](../ui/src/pages/portal/PortalMessagesPage.jsx#L116) Format conversation start date.
- [`ChatError` · L123](../ui/src/pages/portal/PortalMessagesPage.jsx#L123) Show a chat error and retry control.
- [`oneToOne` · L135](../ui/src/pages/portal/PortalMessagesPage.jsx#L135) Recognize direct conversations.
- [`staffChat` · L137](../ui/src/pages/portal/PortalMessagesPage.jsx#L137) Check whether staff can end or reopen a thread.
- [`counterpart` · L139](../ui/src/pages/portal/PortalMessagesPage.jsx#L139) Identify the other party.
- [`threadName` · L141](../ui/src/pages/portal/PortalMessagesPage.jsx#L141) Choose the thread’s display name.
- [`useViewportHeight` · L147](../ui/src/pages/portal/PortalMessagesPage.jsx#L147) Track the available chat height.
- [`update` · L153](../ui/src/pages/portal/PortalMessagesPage.jsx#L153) Recalculate chat dimensions.
- [`QuotedMessage` · L171](../ui/src/pages/portal/PortalMessagesPage.jsx#L171) Show the original message in a reply.
- [`Conversation` · L194](../ui/src/pages/portal/PortalMessagesPage.jsx#L194) Manage the active conversation and editor.
- [`keepNewestInView` · L238](../ui/src/pages/portal/PortalMessagesPage.jsx#L238) Keep new messages visible.
- [`persistDraft` · L266](../ui/src/pages/portal/PortalMessagesPage.jsx#L266) Save the current draft.
- [`flush` · L306](../ui/src/pages/portal/PortalMessagesPage.jsx#L306) Flush pending draft changes.
- [`onVisibility` · L312](../ui/src/pages/portal/PortalMessagesPage.jsx#L312) Handle a hidden or restored tab.
- [`messageFailure` · L322](../ui/src/pages/portal/PortalMessagesPage.jsx#L322) Present message errors.
- [`deleteMessage` · L327](../ui/src/pages/portal/PortalMessagesPage.jsx#L327) Remove an eligible message.
- [`startReply` · L345](../ui/src/pages/portal/PortalMessagesPage.jsx#L345) Quote an existing message.
- [`cancelReply` · L351](../ui/src/pages/portal/PortalMessagesPage.jsx#L351) Discard the pending reply.
- [`jumpTo` · L359](../ui/src/pages/portal/PortalMessagesPage.jsx#L359) Locate the original message.
- [`onEditorChange` · L369](../ui/src/pages/portal/PortalMessagesPage.jsx#L369) Update edited content.
- [`send` · L374](../ui/src/pages/portal/PortalMessagesPage.jsx#L374) Send the message and optional attachment.
- [`loadEarlier` · L419](../ui/src/pages/portal/PortalMessagesPage.jsx#L419) Retrieve older messages.
- [`startNew` · L433](../ui/src/pages/portal/PortalMessagesPage.jsx#L433) Start a related conversation.
- [`toggleArchive` · L442](../ui/src/pages/portal/PortalMessagesPage.jsx#L442) End or reopen the conversation.
- [`attachmentPath` · L461](../ui/src/pages/portal/PortalMessagesPage.jsx#L461) Locate a message attachment.
- [`download` · L463](../ui/src/pages/portal/PortalMessagesPage.jsx#L463) Download the selected attachment.
- [`RecipientPicker` · L608](../ui/src/pages/portal/PortalMessagesPage.jsx#L608) Choose a conversation partner.
- [`close` · L627](../ui/src/pages/portal/PortalMessagesPage.jsx#L627) Dismiss recipient search.
- [`choose` · L632](../ui/src/pages/portal/PortalMessagesPage.jsx#L632) Select a person or company.
- [`onKeyDown` · L638](../ui/src/pages/portal/PortalMessagesPage.jsx#L638) Navigate results by keyboard.
- [`NewChatDialog` · L720](../ui/src/pages/portal/PortalMessagesPage.jsx#L720) Collect the recipient and first message.
- [`start` · L738](../ui/src/pages/portal/PortalMessagesPage.jsx#L738) Create a conversation.
- [`StartConversation` · L804](../ui/src/pages/portal/PortalMessagesPage.jsx#L804) Offer a new conversation.
- [`start` · L813](../ui/src/pages/portal/PortalMessagesPage.jsx#L813) Begin the chosen chat.
- [`PortalMessagesPage` · L844](../ui/src/pages/portal/PortalMessagesPage.jsx#L844) Coordinate inbox, current thread and URL state.
- [`showArchives` · L882](../ui/src/pages/portal/PortalMessagesPage.jsx#L882) Switch between open and ended threads.
- [`onThreadChanged` · L892](../ui/src/pages/portal/PortalMessagesPage.jsx#L892) Refresh the inbox after thread changes.
- [`closeNewChat` · L912](../ui/src/pages/portal/PortalMessagesPage.jsx#L912) Close the creation dialog.
- [`startedNewChat` · L921](../ui/src/pages/portal/PortalMessagesPage.jsx#L921) Open a just-created conversation.
- [`backToList` · L950](../ui/src/pages/portal/PortalMessagesPage.jsx#L950) Return to the mobile inbox.

### ui/src/pages/portal/PortalRecords.jsx

- [`PortalPanel` · L20](../ui/src/pages/portal/PortalRecords.jsx#L20) Frame a portal section.
- [`PortalDate` · L40](../ui/src/pages/portal/PortalRecords.jsx#L40) Format a company date.
- [`PanelLink` · L46](../ui/src/pages/portal/PortalRecords.jsx#L46) Link to related company records.
- [`EmptyText` · L50](../ui/src/pages/portal/PortalRecords.jsx#L50) Explain an empty group.
- [`ProgressBar` · L54](../ui/src/pages/portal/PortalRecords.jsx#L54) Show completion progress.
- [`ServiceCards` · L69](../ui/src/pages/portal/PortalRecords.jsx#L69) List company service cards.
- [`DocumentUpload` · L101](../ui/src/pages/portal/PortalRecords.jsx#L101) Provide the document submission control.
- [`upload` · L109](../ui/src/pages/portal/PortalRecords.jsx#L109) Upload a requested file.
- [`DocumentList` · L141](../ui/src/pages/portal/PortalRecords.jsx#L141) Group checklist records with review status.
- [`PortalEventList` · L176](../ui/src/pages/portal/PortalRecords.jsx#L176) Display dated company events.
- [`PortalOverviewPage` · L202](../ui/src/pages/portal/PortalRecords.jsx#L202) Assemble the company dashboard.
- [`documentTexts` · L314](../ui/src/pages/portal/PortalRecords.jsx#L314) Collect document search text.
- [`serviceTexts` · L315](../ui/src/pages/portal/PortalRecords.jsx#L315) Collect service search text.
- [`DocumentChecklist` · L318](../ui/src/pages/portal/PortalRecords.jsx#L318) Filter and show required files.
- [`PortalServicesPage` · L331](../ui/src/pages/portal/PortalRecords.jsx#L331) Show services and requests.
- [`PortalDocumentsPage` · L361](../ui/src/pages/portal/PortalRecords.jsx#L361) Group missing, submitted and received files.
- [`isReceived` · L366](../ui/src/pages/portal/PortalRecords.jsx#L366) Recognize accepted files.
- [`PortalServicePage` · L395](../ui/src/pages/portal/PortalRecords.jsx#L395) Show one service timeline and checklist.
- [`PortalArchivePage` · L453](../ui/src/pages/portal/PortalRecords.jsx#L453) Find completed work and received documents.

### ui/src/pages/portal/PortalReportsPage.jsx

- [`PortalReportsPage` · L12](../ui/src/pages/portal/PortalReportsPage.jsx#L12) Read published reports and attachments.
- [`reportDate` · L19](../ui/src/pages/portal/PortalReportsPage.jsx#L19) Format a report’s publication date.

### ui/src/pages/portal/PortalServiceRequests.jsx

- [`RequestDate` · L14](../ui/src/pages/portal/PortalServiceRequests.jsx#L14) Format a service request timestamp.
- [`RequestServiceModal` · L20](../ui/src/pages/portal/PortalServiceRequests.jsx#L20) Choose a catalog service and supply notes.
- [`submit` · L28](../ui/src/pages/portal/PortalServiceRequests.jsx#L28) Submit a service request.
- [`ServiceRequestList` · L73](../ui/src/pages/portal/PortalServiceRequests.jsx#L73) Display request decisions and cancellation options.

### ui/src/pages/useTaskDrag.js

- [`columnAt` · L3](../ui/src/pages/useTaskDrag.js#L3) Locate the destination column.
- [`activate` · L5](../ui/src/pages/useTaskDrag.js#L5) Begin an active drag.
- [`useTaskDrag` · L13](../ui/src/pages/useTaskDrag.js#L13) Manage task pointer gestures.
- [`stop` · L22](../ui/src/pages/useTaskDrag.js#L22) End the drag.
- [`autoScroll` · L30](../ui/src/pages/useTaskDrag.js#L30) Scroll near the screen edge.
- [`move` · L43](../ui/src/pages/useTaskDrag.js#L43) Move the dragged card.
- [`up` · L57](../ui/src/pages/useTaskDrag.js#L57) Finish the drop.
- [`holdScroll` · L69](../ui/src/pages/useTaskDrag.js#L69) Control scrolling during a held gesture.
- [`escape` · L70](../ui/src/pages/useTaskDrag.js#L70) Cancel with Escape.
- [`start` · L87](../ui/src/pages/useTaskDrag.js#L87) Prepare a possible drag.
- [`consumeClick` · L118](../ui/src/pages/useTaskDrag.js#L118) Suppress the click following a drag.

## Backend

### core-system/api/campaign_routes.py

- [`_result` · L8](../core-system/api/campaign_routes.py#L8) Format a campaign or contact API response.
- [`route` · L14](../core-system/api/campaign_routes.py#L14) Route contact, audience and campaign operations.
- [`telegram_route` · L47](../core-system/api/campaign_routes.py#L47) People who started the Telegram bot, invite links, and manual linking to contacts.

### core-system/api/routes.py

- [`_cookie` · L41](../core-system/api/routes.py#L41) Build the session cookie.
- [`_session_token` · L50](../core-system/api/routes.py#L50) Read the session identifier from request cookies.
- [`_agent_assignment_name` · L57](../core-system/api/routes.py#L57) Resolve whether staff assignments can use this name.
- [`_visible_clients` · L61](../core-system/api/routes.py#L61) Restrict client records to the current viewer.
- [`_access_snapshot` · L70](../core-system/api/routes.py#L70) Assemble the permitted workspace and hide restricted fields.
- [`response` · L147](../core-system/api/routes.py#L147) Package status, data and response headers.
- [`_require_choice` · L151](../core-system/api/routes.py#L151) Reject unrecognized option values.
- [`_before_cursor` · L156](../core-system/api/routes.py#L156) Validate the cursor for earlier records.
- [`_file` · L165](../core-system/api/routes.py#L165) A stored file, streamed by the server layer (api/server.py) as a forced download.
- [`_billing_document` · L176](../core-system/api/routes.py#L176) An invoice or receipt PDF, or its share link, for one of the company's issued invoices.
- [`_billing_documents` · L205](../core-system/api/routes.py#L205) Invoices and receipts chosen in Billing as one PDF, signed by the person exporting when they ask, and listed in Files.
- [`_shared_document` · L233](../core-system/api/routes.py#L233) An invoice or receipt opened from a share link, without signing in: its details, or the PDF.
- [`upload` · L245](../core-system/api/routes.py#L245) POST /api/uploads: stream one raw file (up to 1 GiB) to disk and return its upload ID.
- [`_drive_viewer` · L268](../core-system/api/routes.py#L268) Who is browsing Files: a portal account's company, or the clients a staff member works with.
- [`_drive_sent` · L280](../core-system/api/routes.py#L280) Download a file a client sent (Files → a client's folder → Sent by the client).
- [`_drive_billing` · L290](../core-system/api/routes.py#L290) An invoice or receipt in Files (crm/billing_files.py): its PDF as the record stands now, or taking it out.
- [`_drive` · L302](../core-system/api/routes.py#L302) Files: My files, team folders, client folders and shared items (crm/drive.py). Portal accounts only view their company's folder and what is shared with their company.
- [`_resource_or_missing` · L343](../core-system/api/routes.py#L343) Return data or a missing-record response.
- [`_chat_route` · L347](../core-system/api/routes.py#L347) Route company conversations, drafts, messages and attachments.
- [`_staff_chat_route` · L389](../core-system/api/routes.py#L389) Route staff or colleague direct conversations.
- [`_portal_document_upload` · L428](../core-system/api/routes.py#L428) Process an authorized portal checklist upload.
- [`_portal_service_request` · L442](../core-system/api/routes.py#L442) Route company service request actions.
- [`_logo_payload` · L457](../core-system/api/routes.py#L457) Prepare logo input for storage.
- [`_photo` · L463](../core-system/api/routes.py#L463) GET /api/photos/{users|clients}/{id}: a picture the signed-in person may see.
- [`can_see` · L475](../core-system/api/routes.py#L475) Check access to the requested photo.
- [`_portal_company` · L490](../core-system/api/routes.py#L490) Handle company details and primary contact operations.
- [`_portal_colleagues` · L509](../core-system/api/routes.py#L509) Portal Settings → Colleagues: everyone at the company sees the list; its admin changes it.
- [`_staff_profile_request` · L532](../core-system/api/routes.py#L532) Review requested legal changes.
- [`_staff_service_request` · L546](../core-system/api/routes.py#L546) Process a staff decision on requested work.
- [`_route` · L560](../core-system/api/routes.py#L560) Match API method and path, enforce access and invoke the feature handler.
- [`_booking_telegram_link` · L1144](../core-system/api/routes.py#L1144) The "Get updates on Telegram" link for someone who just booked, or ''.
- [`dispatch` · L1158](../core-system/api/routes.py#L1158) Decode a request and convert results or errors into API responses.

### core-system/api/server.py

- [`_disposition` · L27](../core-system/api/server.py#L27) Format a file download header.
- [`request_too_large` · L43](../core-system/api/server.py#L43) Return the oversized-request response.
- [`_file_response` · L46](../core-system/api/server.py#L46) Stream an attachment using the web framework.
- [`uploads` · L57](../core-system/api/server.py#L57) Receive a streamed upload.
- [`api` · L70](../core-system/api/server.py#L70) Pass HTTP requests to the dispatcher.
- [`_send_json` · L84](../core-system/api/server.py#L84) Write a JSON HTTP response.
- [`_send_file` · L94](../core-system/api/server.py#L94) Serve a file response.
- [`_handle` · L105](../core-system/api/server.py#L105) Translate an incoming HTTP request into a CRM operation.
- [`run` · L131](../core-system/api/server.py#L131) Launch the HTTP service.

### core-system/crm/access.py

- [`normalize_role` · L27](../core-system/crm/access.py#L27) Map former role names to current names.
- [`permissions` · L31](../core-system/crm/access.py#L31) List enabled permissions for a role.
- [`allows` · L35](../core-system/crm/access.py#L35) Test one permission.
- [`agent_name` · L39](../core-system/crm/access.py#L39) An Agent also works for the clients they manage. Those name the manager, so only a unique name counts.
- [`sees_client` · L44](../core-system/crm/access.py#L44) Whether someone without clientsAll works with this client. agent comes from agent_name.
- [`migrate_roles` · L50](../core-system/crm/access.py#L50) Update legacy role names in stored records.

### core-system/crm/billing_allocations.py

- [`_cents` · L6](../core-system/crm/billing_allocations.py#L6) Convert monetary values to whole cents.
- [`_line_totals` · L10](../core-system/crm/billing_allocations.py#L10) Distribute the invoice total and VAT across lines.
- [`_allocate` · L26](../core-system/crm/billing_allocations.py#L26) Apply payment amounts to the remaining line balances.
- [`decorate_invoice` · L35](../core-system/crm/billing_allocations.py#L35) Add balances without changing issued line amounts or stored payment records.

### core-system/crm/billing_documents.py

- [`company` · L18](../core-system/crm/billing_documents.py#L18) The client as printed on its documents, or None when it is unknown or deleted.
- [`receipt_figures` · L36](../core-system/crm/billing_documents.py#L36) The invoice when this payment was recorded, and today.
- [`render_html` · L50](../core-system/crm/billing_documents.py#L50) The document as HTML: a receipt for payment, otherwise the invoice.
- [`documents_file` · L68](../core-system/crm/billing_documents.py#L68) One or several (invoice, payment or None, company) records as one PDF, each signed when signature is given.

### core-system/crm/billing_files.py

- [`_now` · L29](../core-system/crm/billing_files.py#L29) Get the current billing-file timestamp.
- [`_key` · L33](../core-system/crm/billing_files.py#L33) The document's kind and the ID of its record.
- [`_digest` · L38](../core-system/crm/billing_files.py#L38) A fingerprint of what the document says, to tell later whether it changed after signing.
- [`save` · L62](../core-system/crm/billing_files.py#L62) Put (invoice, payment or None, company) records in Files, or a new signature on those already there.
- [`_signature` · L80](../core-system/crm/billing_files.py#L80) The entry's signature as crm/signatures.py prints it, or None when it was never signed.
- [`signature` · L88](../core-system/crm/billing_files.py#L88) The signature on an invoice or receipt in Files, for its share link.
- [`counts` · L96](../core-system/crm/billing_files.py#L96) How many invoices and receipts of each client are in Files.
- [`_entry` · L104](../core-system/crm/billing_files.py#L104) Prepare an invoice or receipt for a Files listing.
- [`listing` · L125](../core-system/crm/billing_files.py#L125) These clients' invoices and receipts in Files as their records stand now, last added or signed first.
- [`_found` · L141](../core-system/crm/billing_files.py#L141) Look up a saved document within permitted companies.
- [`document` · L148](../core-system/crm/billing_files.py#L148) The entry's PDF, printed from the record as it is now, with its signature.
- [`remove` · L156](../core-system/crm/billing_files.py#L156) Take an entry out of Files, with its signature, and stop its link. The record stays in Billing.
- [`add_shared` · L173](../core-system/crm/billing_files.py#L173) One time: the invoices and receipts whose share links worked before Files listed them.

### core-system/crm/cache.py

- [`_client` · L21](../core-system/crm/cache.py#L21) Get the configured Redis connection.
- [`status` · L29](../core-system/crm/cache.py#L29) Report cache availability.
- [`read_workspace` · L38](../core-system/crm/cache.py#L38) Look up a cached workspace.
- [`store_workspace` · L64](../core-system/crm/cache.py#L64) Save a workspace snapshot to the cache.

### core-system/crm/campaigns.py

- [`_now` · L18](../core-system/crm/campaigns.py#L18) Timestamp a contact or campaign change.
- [`_field` · L22](../core-system/crm/campaigns.py#L22) Validate a text field’s size.
- [`_telegram_destination` · L29](../core-system/crm/campaigns.py#L29) Build a Telegram contact destination from a phone number or username.
- [`_contact` · L46](../core-system/crm/campaigns.py#L46) Format a stored contact.
- [`_contacts` · L65](../core-system/crm/campaigns.py#L65) Fetch contacts in visible companies.
- [`list_contacts` · L82](../core-system/crm/campaigns.py#L82) Return the contact directory.
- [`save_contact` · L87](../core-system/crm/campaigns.py#L87) Add or edit a contact. Inside a caller's transaction (connection), the caller holds the lock.
- [`_campaign` · L145](../core-system/crm/campaigns.py#L145) Format a campaign summary.
- [`_recipients` · L159](../core-system/crm/campaigns.py#L159) Load the campaign audience and outcomes.
- [`_detail` · L166](../core-system/crm/campaigns.py#L166) Build one campaign with history and recipients.
- [`list_campaigns` · L199](../core-system/crm/campaigns.py#L199) Return campaign summaries.
- [`get_campaign` · L218](../core-system/crm/campaigns.py#L218) Get the chosen campaign.
- [`send_telegram_campaign` · L224](../core-system/crm/campaigns.py#L224) Deliver the campaign message to every pending recipient who started the bot.
- [`send_campaign` · L293](../core-system/crm/campaigns.py#L293) Send an In Progress campaign on its channel. Only Telegram and Email can be sent from the CRM.
- [`send_email_campaign` · L306](../core-system/crm/campaigns.py#L306) Email the campaign message to every pending recipient through the Stalwart mailbox server.
- [`_replace_audience` · L370](../core-system/crm/campaigns.py#L370) Replace the selected recipient set.
- [`_event` · L406](../core-system/crm/campaigns.py#L406) Record a campaign history entry.
- [`_edit_draft` · L413](../core-system/crm/campaigns.py#L413) Update editable draft fields.
- [`_transition` · L443](../core-system/crm/campaigns.py#L443) Apply a permitted campaign state change.
- [`save_campaign` · L474](../core-system/crm/campaigns.py#L474) Save campaign edits, status or recipient outcomes.

### core-system/crm/chat.py

- [`_timestamp` · L37](../core-system/crm/chat.py#L37) Format a conversation timestamp.
- [`_subject` · L48](../core-system/crm/chat.py#L48) Validate the conversation subject.
- [`_thread` · L57](../core-system/crm/chat.py#L57) Format a client thread.
- [`_tables` · L75](../core-system/crm/chat.py#L75) Choose client or direct-chat storage.
- [`_message_select` · L80](../core-system/crm/chat.py#L80) Build the message query.
- [`_quoted` · L97](../core-system/crm/chat.py#L97) Prepare a quoted message preview.
- [`_message` · L108](../core-system/crm/chat.py#L108) viewer marks one-to-one chats (own); user_id decides canDelete in either chat.
- [`_reply_target` · L129](../core-system/crm/chat.py#L129) Check that a reply points to a permitted message.
- [`_drafts_by_thread` · L142](../core-system/crm/chat.py#L142) Group draft previews by conversation.
- [`_read_draft` · L150](../core-system/crm/chat.py#L150) Read a personal draft.
- [`_save_draft` · L162](../core-system/crm/chat.py#L162) Write or clear a draft.
- [`_visible_thread` · L179](../core-system/crm/chat.py#L179) Locate a client conversation within access scope.
- [`list_threads` · L185](../core-system/crm/chat.py#L185) Return company conversations.
- [`open_thread` · L200](../core-system/crm/chat.py#L200) Open a conversation with a client.
- [`read_thread` · L233](../core-system/crm/chat.py#L233) Load a client conversation and its messages.
- [`save_draft` · L248](../core-system/crm/chat.py#L248) Persist a company conversation draft.
- [`_read_messages` · L255](../core-system/crm/chat.py#L255) Read a page of messages.
- [`update_archive` · L269](../core-system/crm/chat.py#L269) End or reopen a conversation.
- [`send_message` · L287](../core-system/crm/chat.py#L287) Save a company message and associated content.
- [`alert` · L292](../core-system/crm/chat.py#L292) Queue a relevant message notification.
- [`_store_message` · L302](../core-system/crm/chat.py#L302) Save a message once per request ID. alert tells the other side when it is new.
- [`get_attachment` · L343](../core-system/crm/chat.py#L343) Retrieve a company chat attachment.
- [`_read_attachment` · L349](../core-system/crm/chat.py#L349) Resolve an authorized message file.
- [`_delete_message` · L358](../core-system/crm/chat.py#L358) Mark the caller's own message deleted. The row and its file stay in the database.
- [`delete_message` · L369](../core-system/crm/chat.py#L369) Remove an eligible client conversation message.
- [`delete_customer_message` · L375](../core-system/crm/chat.py#L375) Delete a file message from the portal's My files list: the sender's own messages only.
- [`delete_staff_message` · L387](../core-system/crm/chat.py#L387) Remove an eligible direct message.
- [`_eligible_peer` · L396](../core-system/crm/chat.py#L396) Check whether a recipient can participate.
- [`_staff_thread` · L404](../core-system/crm/chat.py#L404) Format a direct thread.
- [`staff_inbox` · L419](../core-system/crm/chat.py#L419) List direct conversations and eligible people.
- [`open_staff_thread` · L445](../core-system/crm/chat.py#L445) Open a one-to-one conversation; fresh works as in open_thread.
- [`update_staff_archive` · L475](../core-system/crm/chat.py#L475) End or reopen a staff conversation. Either participant may do either.
- [`_staff_thread_row` · L492](../core-system/crm/chat.py#L492) Find a thread for this participant.
- [`read_staff_thread` · L499](../core-system/crm/chat.py#L499) Read direct conversation messages.
- [`save_staff_draft` · L514](../core-system/crm/chat.py#L514) Persist a direct conversation draft.
- [`send_staff_message` · L520](../core-system/crm/chat.py#L520) Send a staff or colleague message.
- [`get_staff_attachment` · L531](../core-system/crm/chat.py#L531) Retrieve a direct message attachment.

### core-system/crm/client_delivery.py

- [`_report` · L11](../core-system/crm/client_delivery.py#L11) Format a published report.
- [`list_reports` · L21](../core-system/crm/client_delivery.py#L21) List reports for one company.
- [`task_report` · L29](../core-system/crm/client_delivery.py#L29) Read the report attached to a task.
- [`publish_report` · L35](../core-system/crm/client_delivery.py#L35) Publish the completed task’s report for the client.
- [`report_attachment` · L70](../core-system/crm/client_delivery.py#L70) Retrieve a report attachment.
- [`list_invoices` · L81](../core-system/crm/client_delivery.py#L81) The company's issued invoices with their lines and payments, newest first; just the IDs in only when given.
- [`invoice_client` · L118](../core-system/crm/client_delivery.py#L118) The client of an issued invoice, or None.
- [`billing_records` · L126](../core-system/crm/client_delivery.py#L126) (invoice, payment, company) for each (invoice ID, payment ID or None) in wanted, or None if any is missing.
- [`billing_record` · L145](../core-system/crm/client_delivery.py#L145) The one record of billing_records for an invoice, or for one of its payments, or None.

### core-system/crm/company_members.py

- [`_require_admin` · L27](../core-system/crm/company_members.py#L27) Require the current company administrator.
- [`_rows` · L35](../core-system/crm/company_members.py#L35) Fetch membership records.
- [`_member` · L44](../core-system/crm/company_members.py#L44) Resolve a permitted member.
- [`_person` · L51](../core-system/crm/company_members.py#L51) Prepare colleague details.
- [`members` · L62](../core-system/crm/company_members.py#L62) The company's portal logins. The admin also sees turned-off logins and last sign-ins.
- [`_text` · L78](../core-system/crm/company_members.py#L78) Validate an invitation field.
- [`invite` · L85](../core-system/crm/company_members.py#L85) Create a portal login for a colleague and return it with its one-time invitation token.
- [`renew` · L113](../core-system/crm/company_members.py#L113) A new one-time link for a colleague who has not accepted yet; the old link stops working.
- [`set_status` · L126](../core-system/crm/company_members.py#L126) Turn a colleague's sign-in off (Inactive) or back on (Active).

### core-system/crm/config.py

- [`load_database_config` · L17](../core-system/crm/config.py#L17) HELOT_DATABASE_URL, or libpq's own PGHOST, PGDATABASE, PGUSER and PGPASSWORD when it is empty.

### core-system/crm/consultation_messages.py

- [`_now` · L24](../core-system/crm/consultation_messages.py#L24) Timestamp an outgoing update.
- [`_booking` · L28](../core-system/crm/consultation_messages.py#L28) Find a consultation.
- [`_contact_id` · L34](../core-system/crm/consultation_messages.py#L34) Match the booking to a contact.
- [`_has_contact` · L38](../core-system/crm/consultation_messages.py#L38) The booking's contact exists while its client record does (deleted clients are hidden).
- [`_subscriber` · L45](../core-system/crm/consultation_messages.py#L45) Find the linked bot subscriber.
- [`_recipient` · L49](../core-system/crm/consultation_messages.py#L49) Resolve a delivery destination.
- [`_valid_email` · L53](../core-system/crm/consultation_messages.py#L53) Validate the booking email.
- [`_result` · L57](../core-system/crm/consultation_messages.py#L57) Describe delivery outcome.
- [`options` · L66](../core-system/crm/consultation_messages.py#L66) Which channels can reach the person now, and the updates already sent (newest first).
- [`status` · L107](../core-system/crm/consultation_messages.py#L107) Look up an earlier update attempt.
- [`send` · L118](../core-system/crm/consultation_messages.py#L118) Deliver a consultation message.
- [`_replay` · L173](../core-system/crm/consultation_messages.py#L173) Return the existing result of a repeated request.
- [`invite_link` · L179](../core-system/crm/consultation_messages.py#L179) A one-time Start link that connects the person's Telegram chat to the booking's contact.

### core-system/crm/contact_messages.py

- [`_now` · L16](../core-system/crm/contact_messages.py#L16) Timestamp a direct message.
- [`_contact` · L20](../core-system/crm/contact_messages.py#L20) Locate a visible contact.
- [`linked_subscriber` · L27](../core-system/crm/contact_messages.py#L27) The active Telegram chat linked to a contact, if any.
- [`_result` · L35](../core-system/crm/contact_messages.py#L35) Format a delivery result.
- [`options` · L42](../core-system/crm/contact_messages.py#L42) Offer available delivery channels.
- [`status` · L69](../core-system/crm/contact_messages.py#L69) Read an earlier delivery attempt.
- [`validate` · L77](../core-system/crm/contact_messages.py#L77) Check a composer request. Returns (channel, request_id, subject, text); the subject is '' for Telegram.
- [`deliver` · L99](../core-system/crm/contact_messages.py#L99) Send one claimed message. Call only after the Sending claim is committed.
- [`send` · L132](../core-system/crm/contact_messages.py#L132) Send through the chosen provider.
- [`_replay` · L181](../core-system/crm/contact_messages.py#L181) Handle a repeated attempt without blindly sending again.

### core-system/crm/database.py

- [`__init__` · L20](../core-system/crm/database.py#L20) Wrap the PostgreSQL connection.
- [`execute` · L23](../core-system/crm/database.py#L23) Execute a parameterized statement.
- [`get_connection` · L30](../core-system/crm/database.py#L30) Open a database connection.
- [`lock_writes` · L37](../core-system/crm/database.py#L37) Serialize writes that rely on a prior read in the same transaction.
- [`_run_probe` · L46](../core-system/crm/database.py#L46) Check database responsiveness.
- [`healthy` · L55](../core-system/crm/database.py#L55) Says whether the database answers, within about wait seconds.
- [`init_db` · L73](../core-system/crm/database.py#L73) Initialize the schema and apply migrations.
- [`_apply_data_migrations` · L82](../core-system/crm/database.py#L82) Run each one-time data step once, in the transaction that records it in data_migrations.

### core-system/crm/deletion.py

- [`_now` · L24](../core-system/crm/deletion.py#L24) Timestamp a deletion.
- [`delete_record` · L28](../core-system/crm/deletion.py#L28) Mark a supported record deleted and record the activity.
- [`delete_user` · L45](../core-system/crm/deletion.py#L45) Hide an account. It is also deactivated, so it cannot sign in or be chosen anywhere.
- [`delete_contact` · L63](../core-system/crm/deletion.py#L63) Remove a nonprimary contact within scope.
- [`delete_campaign` · L78](../core-system/crm/deletion.py#L78) Mark a campaign deleted.
- [`delete_service_request` · L90](../core-system/crm/deletion.py#L90) A portal user hides one of the company's requests. A pending request is cancelled too.
- [`delete_customer_upload` · L111](../core-system/crm/deletion.py#L111) Withdraw a checklist upload that staff have not reviewed yet.
- [`discard_draft_invoice` · L148](../core-system/crm/deletion.py#L148) Discards a draft invoice that was never issued. Issued invoices are financial records and stay.

### core-system/crm/drive.py

- [`staff` · L77](../core-system/crm/drive.py#L77) Check for a staff viewer.
- [`admin` · L81](../core-system/crm/drive.py#L81) Check for an administrator.
- [`_now` · L93](../core-system/crm/drive.py#L93) Timestamp a storage operation.
- [`clean_name` · L97](../core-system/crm/drive.py#L97) Validate a file or folder name.
- [`_chain` · L105](../core-system/crm/drive.py#L105) The item first, then each parent folder up to the top of its space.
- [`_shares` · L119](../core-system/crm/drive.py#L119) Active shares by item, without people or companies that were deleted.
- [`_matches` · L142](../core-system/crm/drive.py#L142) Compare a share with the current viewer.
- [`_share_level` · L152](../core-system/crm/drive.py#L152) Compute effective access from grants.
- [`_owner_gone` · L156](../core-system/crm/drive.py#L156) Detect a departed owner.
- [`_space_level` · L161](../core-system/crm/drive.py#L161) 'own' (My files, or a deleted account's files for an Administrator), 'edit' (team member, or staff who work with the client of a client folder), 'view' (a company in its own folder) or ''.
- [`_decide` · L184](../core-system/crm/drive.py#L184) Determine effective item rights.
- [`_gone` · L197](../core-system/crm/drive.py#L197) Deleted, inside a deleted folder, or in the folder of a deleted client: hidden from everyone.
- [`_rights` · L206](../core-system/crm/drive.py#L206) Resolve permissions for a drive item.
- [`_people` · L214](../core-system/crm/drive.py#L214) Look up relevant people.
- [`_share_json` · L222](../core-system/crm/drive.py#L222) Format sharing information.
- [`_item_json` · L229](../core-system/crm/drive.py#L229) Prepare a file or folder listing entry.
- [`_place_id` · L256](../core-system/crm/drive.py#L256) Convert storage space to a navigation identifier.
- [`_place_space` · L260](../core-system/crm/drive.py#L260) Resolve a visible location to storage.
- [`places` · L268](../core-system/crm/drive.py#L268) List available storage locations.
- [`_place_label` · L289](../core-system/crm/drive.py#L289) Label a storage location.
- [`_client_name` · L301](../core-system/crm/drive.py#L301) Look up a company folder name.
- [`_top_path` · L306](../core-system/crm/drive.py#L306) The path to the top of a space. A company reaches its own folder through Shared with you.
- [`_client_reach` · L318](../core-system/crm/drive.py#L318) A client folder reaches its company, view only: shown to staff like a share from above.
- [`_top_rows` · L326](../core-system/crm/drive.py#L326) Find top-level items.
- [`_virtual` · L333](../core-system/crm/drive.py#L333) A read-only entry that opens another place: a client folder, or what a client sent.
- [`_sees_sent` · L340](../core-system/crm/drive.py#L340) Check visibility of sent files.
- [`_client_folders` · L344](../core-system/crm/drive.py#L344) The folder of every client the staff member works with, by company name.
- [`_sent` · L365](../core-system/crm/drive.py#L365) What the client sent us, as far as the viewer's role sees it elsewhere; None without access.
- [`sent_file` · L379](../core-system/crm/drive.py#L379) Download one file the client sent, for staff whose role sees that kind of file for this client.
- [`_listing` · L387](../core-system/crm/drive.py#L387) Compose an authorized directory listing.
- [`_shared_with` · L398](../core-system/crm/drive.py#L398) The top items shared with the viewer that they do not already reach through their own folders.
- [`browse` · L429](../core-system/crm/drive.py#L429) One place (My files, Shared with me, a team folder, Clients, a client's folder, what a client sent, or invoices and receipts) or one folder, with what the viewer may do there.
- [`_target` · L508](../core-system/crm/drive.py#L508) The space and parent folder a new item goes into, after checking the viewer may add there.
- [`_for_client` · L536](../core-system/crm/drive.py#L536) What reaches a client through its folder is recorded on that client's activity, like a share.
- [`_insert` · L543](../core-system/crm/drive.py#L543) Insert a folder or file entry.
- [`create_folder` · L553](../core-system/crm/drive.py#L553) Create a named folder.
- [`add_file` · L562](../core-system/crm/drive.py#L562) Attach an upload to a drive location.
- [`_managed` · L574](../core-system/crm/drive.py#L574) Require management rights over an item.
- [`rename` · L586](../core-system/crm/drive.py#L586) Change a drive entry’s name.
- [`delete` · L594](../core-system/crm/drive.py#L594) Remove an item from visible storage.
- [`download` · L602](../core-system/crm/drive.py#L602) Serve a permitted file.
- [`share_targets` · L610](../core-system/crm/drive.py#L610) People, roles and client companies this staff member can share with.
- [`_shared_item` · L626](../core-system/crm/drive.py#L626) Resolve the item being shared.
- [`_share_lists` · L637](../core-system/crm/drive.py#L637) Load available and selected grants.
- [`get_shares` · L643](../core-system/crm/drive.py#L643) Return current sharing details.
- [`_wanted` · L649](../core-system/crm/drive.py#L649) Validate requested recipients and levels.
- [`set_shares` · L673](../core-system/crm/drive.py#L673) Replace who an item is shared with. Removed or changed shares are marked, never deleted.

### core-system/crm/environment.py

- [`getenv` · L6](../core-system/crm/environment.py#L6) Prefer HELOT_ values, including explicit empty values, then the former name.

### core-system/crm/export_documents.py

- [`_text` · L46](../core-system/crm/export_documents.py#L46) Prepare plain export text.
- [`checked` · L55](../core-system/crm/export_documents.py#L55) The table to print, or ExportError: a title, a subtitle, and one or two sections.
- [`_advances` · L92](../core-system/crm/export_documents.py#L92) Latin and Khmer character widths in em, regular and bold, read from the fonts once.
- [`_padding` · L108](../core-system/crm/export_documents.py#L108) A cell's left and right padding together, in mm: less in small print, for more text.
- [`_span` · L113](../core-system/crm/export_documents.py#L113) How wide text prints on one line, in em, with a little room to spare.
- [`_syllables` · L138](../core-system/crm/export_documents.py#L138) A run of Khmer cut before each letter cluster that carries a vowel.
- [`_breakable` · L162](../core-system/crm/export_documents.py#L162) Text with a zero-width space where a Khmer line may wrap, for the printer to wrap there.
- [`_pieces` · L167](../core-system/crm/export_documents.py#L167) The parts of text a column should fit whole: words, and in Khmer and Chinese, which have no spaces between words, three syllables or two characters, the usual length of a word.
- [`_measure` · L199](../core-system/crm/export_documents.py#L199) Each column's (narrowest, widest, longest word) width in em.
- [`_room` · L228](../core-system/crm/export_documents.py#L228) Em that fit across the page between the cells' padding.
- [`_balance` · L233](../core-system/crm/export_documents.py#L233) The fewest lines the tallest cell needs, column widths (em) that fill the room, and whether every word fits whole.
- [`layout` · L264](../core-system/crm/export_documents.py#L264) Page orientation, text size and column shares (percent) for the sections.
- [`fit` · L273](../core-system/crm/export_documents.py#L273) Fit content into the printable layout.
- [`render_html` · L295](../core-system/crm/export_documents.py#L295) Render report tables for PDF printing.
- [`export_pdf` · L307](../core-system/crm/export_documents.py#L307) The PDF of the requested table, named like the Excel and CSV exports, signed by user when asked.

### core-system/crm/files.py

- [`root` · L34](../core-system/crm/files.py#L34) Locate configured file storage.
- [`path_for` · L38](../core-system/crm/files.py#L38) Resolve a storage key to a path.
- [`clean_name` · L44](../core-system/crm/files.py#L44) Normalize the uploaded filename.
- [`size_label` · L51](../core-system/crm/files.py#L51) Format the file size.
- [`_new_key` · L57](../core-system/crm/files.py#L57) Generate a new storage key.
- [`_check_space` · L65](../core-system/crm/files.py#L65) Check available storage.
- [`write_stream` · L72](../core-system/crm/files.py#L72) Copy exactly length bytes to a new file. Returns (key, size, sha256).
- [`write_bytes` · L102](../core-system/crm/files.py#L102) Persist binary file content.
- [`_now` · L108](../core-system/crm/files.py#L108) Timestamp a stored upload.
- [`receive` · L112](../core-system/crm/files.py#L112) Store a streamed upload for user_id and return its ID, name and size.
- [`claim` · L152](../core-system/crm/files.py#L152) Turn a request's attachment into a stored file, inside the caller's transaction.
- [`open` · L178](../core-system/crm/files.py#L178) Open the file stream.
- [`size` · L184](../core-system/crm/files.py#L184) Get the response length.
- [`body` · L188](../core-system/crm/files.py#L188) Prepare the response body.

### core-system/crm/imports.py

- [`__init__` · L109](../core-system/crm/imports.py#L109) Initialize import validation state.
- [`tr` · L119](../core-system/crm/imports.py#L119) A fixed label (or list of labels) that the browser translates.
- [`client_index` · L141](../core-system/crm/imports.py#L141) Index clients for matching.
- [`_key` · L152](../core-system/crm/imports.py#L152) Normalize text for matching.
- [`_reg_key` · L156](../core-system/crm/imports.py#L156) Normalize a registration identifier.
- [`_rows` · L160](../core-system/crm/imports.py#L160) Read submitted spreadsheet rows.
- [`_options` · L188](../core-system/crm/imports.py#L188) Validate import choices.
- [`_check_lengths` · L200](../core-system/crm/imports.py#L200) Enforce field length limits.
- [`_required` · L209](../core-system/crm/imports.py#L209) Require mandatory values.
- [`_choice` · L215](../core-system/crm/imports.py#L215) Validate a controlled value.
- [`_date` · L229](../core-system/crm/imports.py#L229) Read ISO dates, day/month/year dates and dates such as 20 Dec 2026.
- [`_email` · L256](../core-system/crm/imports.py#L256) Validate an imported email.
- [`_staff` · L262](../core-system/crm/imports.py#L262) Resolve a staff member.
- [`_service` · L269](../core-system/crm/imports.py#L269) Match a service definition.
- [`_client_ref` · L277](../core-system/crm/imports.py#L277) Resolve a company reference.
- [`_client_context` · L298](../core-system/crm/imports.py#L298) Prepare company import lookup data.
- [`_client_existing` · L314](../core-system/crm/imports.py#L314) Index existing companies.
- [`_prepare_client` · L326](../core-system/crm/imports.py#L326) Validate a proposed company.
- [`_client_duplicate` · L355](../core-system/crm/imports.py#L355) Detect a duplicate company.
- [`_create_client` · L367](../core-system/crm/imports.py#L367) Insert a checked company.
- [`_contact_context` · L373](../core-system/crm/imports.py#L373) Prepare contact lookup data.
- [`_contact_existing` · L393](../core-system/crm/imports.py#L393) Index existing contacts.
- [`_prepare_contact` · L400](../core-system/crm/imports.py#L400) Validate a proposed contact.
- [`_contact_duplicate` · L425](../core-system/crm/imports.py#L425) Detect a duplicate person.
- [`_create_contact` · L437](../core-system/crm/imports.py#L437) Insert a checked contact.
- [`_engagement_context` · L443](../core-system/crm/imports.py#L443) Prepare engagement lookup data.
- [`_owners` · L458](../core-system/crm/imports.py#L458) Resolve assigned agents.
- [`_known_id` · L470](../core-system/crm/imports.py#L470) Recognize an existing identifier.
- [`_prepare_engagement` · L474](../core-system/crm/imports.py#L474) Validate a proposed engagement.
- [`_engagement_duplicate` · L505](../core-system/crm/imports.py#L505) Detect overlapping engagement records.
- [`clash` · L508](../core-system/crm/imports.py#L508) Compare two potential matches.
- [`_create_engagement` · L523](../core-system/crm/imports.py#L523) Insert a checked engagement.
- [`_task_context` · L535](../core-system/crm/imports.py#L535) Prepare task lookup data.
- [`_prepare_task` · L548](../core-system/crm/imports.py#L548) Validate a proposed task.
- [`_task_duplicate` · L572](../core-system/crm/imports.py#L572) Detect an existing task.
- [`_create_task` · L583](../core-system/crm/imports.py#L583) Insert a checked task.
- [`run` · L597](../core-system/crm/imports.py#L597) Check (and with commit, import) spreadsheet rows. Returns one result per row.

### core-system/crm/photos.py

- [`open_image` · L21](../core-system/crm/photos.py#L21) An uploaded JPG, PNG or WebP (base64) as an upright RGBA picture, or ValueError with a message to show.
- [`process` · L47](../core-system/crm/photos.py#L47) Validate an uploaded JPG, PNG or WebP (base64) and return the stored WebP (base64).
- [`url` · L67](../core-system/crm/photos.py#L67) The API path the UI loads a picture from, or "" when there is none.
- [`user_versions` · L72](../core-system/crm/photos.py#L72) Read photo versions for users.
- [`client_versions` · L77](../core-system/crm/photos.py#L77) Read logo versions for companies.
- [`user_owner` · L82](../core-system/crm/photos.py#L82) (role, company id) of a live account, or None.
- [`read` · L91](../core-system/crm/photos.py#L91) Retrieve the requested image.
- [`save_logo` · L102](../core-system/crm/photos.py#L102) Store a processed logo, or remove it when data is empty.
- [`file_for` · L113](../core-system/crm/photos.py#L113) The picture's bytes when can_see_client(company id) allows it; staff pictures are always visible.

### core-system/crm/primary_contacts.py

- [`_people` · L13](../core-system/crm/primary_contacts.py#L13) Gather candidate contacts and accounts.
- [`_matched` · L34](../core-system/crm/primary_contacts.py#L34) Find an account matching a person.
- [`_is_admin` · L52](../core-system/crm/primary_contacts.py#L52) Check the current primary administrator.
- [`_link_primary` · L57](../core-system/crm/primary_contacts.py#L57) Link the company's current primary contact to a login, which makes that login the company admin.
- [`link_new_login` · L75](../core-system/crm/primary_contacts.py#L75) Make a login that staff just created for the company's primary contact its admin.
- [`backfill_admins` · L97](../core-system/crm/primary_contacts.py#L97) Once, at the release that added company admins: link each primary contact to the login that already counted as them (_matched), so existing companies keep their admin.
- [`choices` · L120](../core-system/crm/primary_contacts.py#L120) List eligible replacement people.
- [`switch` · L141](../core-system/crm/primary_contacts.py#L141) Apply a primary contact change.

### core-system/crm/printing.py

- [`cents` · L22](../core-system/crm/printing.py#L22) Convert values to currency cents.
- [`money` · L26](../core-system/crm/printing.py#L26) Format money for printing.
- [`day` · L31](../core-system/crm/printing.py#L31) '2026-12-20' or '20 Dec 2026' as '20 Dec 2026'.
- [`templates` · L39](../core-system/crm/printing.py#L39) Load PDF layout templates.
- [`our_logo` · L48](../core-system/crm/printing.py#L48) Provide issuer branding for print.
- [`print_pdf` · L52](../core-system/crm/printing.py#L52) One PDF of the HTML documents in order. Each starts on a new page and numbers its own pages.

### core-system/crm/profile_requests.py

- [`_timestamp` · L39](../core-system/crm/profile_requests.py#L39) Timestamp a legal change request.
- [`company_profile` · L43](../core-system/crm/profile_requests.py#L43) The details a portal customer sees and edits for their own company.
- [`_row` · L48](../core-system/crm/profile_requests.py#L48) Format the request for display.
- [`_select` · L64](../core-system/crm/profile_requests.py#L64) Build a request lookup.
- [`list_pending` · L72](../core-system/crm/profile_requests.py#L72) Every company's waiting request, for staff.
- [`latest` · L77](../core-system/crm/profile_requests.py#L77) The waiting request, or the last answered one, for the company's portal.
- [`_clean` · L83](../core-system/crm/profile_requests.py#L83) Validate proposed company fields.
- [`submit` · L92](../core-system/crm/profile_requests.py#L92) Save contact details now and keep legal changes as the company's one pending request.
- [`cancel` · L149](../core-system/crm/profile_requests.py#L149) Withdraw a pending change.
- [`find` · L163](../core-system/crm/profile_requests.py#L163) Find a specific request.
- [`decide` · L169](../core-system/crm/profile_requests.py#L169) Approve (apply the changes to the client record) or decline a waiting request in one transaction.

### core-system/crm/provider_http.py

- [`redirect_request` · L7](../core-system/crm/provider_http.py#L7) Decline provider HTTP redirects.

### core-system/crm/receipt_links.py

- [`_stamp` · L36](../core-system/crm/receipt_links.py#L36) Format a link timestamp.
- [`_now` · L41](../core-system/crm/receipt_links.py#L41) Get the current link time.
- [`_link` · L45](../core-system/crm/receipt_links.py#L45) Prepare sharing metadata.
- [`_working` · L51](../core-system/crm/receipt_links.py#L51) Find a working link for one record.
- [`working` · L59](../core-system/crm/receipt_links.py#L59) The working links of these invoices and payments by record ID; none while sharing is off.
- [`_kind` · L69](../core-system/crm/receipt_links.py#L69) Identify an invoice or receipt link.
- [`receipt_number` · L73](../core-system/crm/receipt_links.py#L73) Derive a receipt number from its payment.
- [`_policy` · L81](../core-system/crm/receipt_links.py#L81) Read the current sharing policy.
- [`_allow` · L86](../core-system/crm/receipt_links.py#L86) Check the caller’s sharing privileges.
- [`current` · L93](../core-system/crm/receipt_links.py#L93) Read the active link for one document.
- [`_manageable_clients` · L99](../core-system/crm/receipt_links.py#L99) Determine companies whose links may be managed.
- [`management` · L108](../core-system/crm/receipt_links.py#L108) List authorized links or preview a specific document.
- [`save_policy` · L132](../core-system/crm/receipt_links.py#L132) Update the sharing audience and lifetime.
- [`stop_by_id` · L140](../core-system/crm/receipt_links.py#L140) Revoke a managed link by identifier.
- [`share` · L158](../core-system/crm/receipt_links.py#L158) The invoice's or payment's working link, made now when it has none. number is for History.
- [`stop` · L181](../core-system/crm/receipt_links.py#L181) Stop the invoice's or payment's working link; it then opens nothing for anyone.
- [`stop_working` · L188](../core-system/crm/receipt_links.py#L188) Stop the working link for a billing record.
- [`opened` · L200](../core-system/crm/receipt_links.py#L200) The working kind link for token with its client_id, invoice_id and payment_id, or None.
- [`public_view` · L215](../core-system/crm/receipt_links.py#L215) What someone with the link sees: a receipt, or without a payment the invoice, signed when its PDF is.
- [`public_invoice` · L223](../core-system/crm/receipt_links.py#L223) The invoice as its PDF shows it now: lines, totals, payments received and the company.
- [`public_receipt` · L241](../core-system/crm/receipt_links.py#L241) What someone with the link sees: the receipt, the invoice it paid, and the company.

### core-system/crm/repository.py

- [`_legacy_password_hash` · L167](../core-system/crm/repository.py#L167) Support verification of earlier account credentials.
- [`hash_password` · L172](../core-system/crm/repository.py#L172) Prepare a stored password verifier.
- [`_valid_password` · L178](../core-system/crm/repository.py#L178) Check the submitted account password.
- [`today` · L199](../core-system/crm/repository.py#L199) Get the current business day.
- [`parse_date` · L203](../core-system/crm/repository.py#L203) Parse a stored calendar value.
- [`full_date` · L215](../core-system/crm/repository.py#L215) Format a complete date.
- [`dated` · L219](../core-system/crm/repository.py#L219) Resolve a supplied date or its fallback.
- [`cents` · L226](../core-system/crm/repository.py#L226) Convert a monetary amount to cents.
- [`_token_hash` · L239](../core-system/crm/repository.py#L239) Prepare a token lookup value.
- [`_initials` · L243](../core-system/crm/repository.py#L243) Derive initials from a name.
- [`_row_to_client` · L252](../core-system/crm/repository.py#L252) Format a client row.
- [`_row_to_engagement` · L280](../core-system/crm/repository.py#L280) Format an engagement row.
- [`_engagements` · L315](../core-system/crm/repository.py#L315) Load engagements and related details.
- [`_row_to_document` · L330](../core-system/crm/repository.py#L330) Format a document checklist row.
- [`_row_to_task` · L347](../core-system/crm/repository.py#L347) Format a task row.
- [`_row_to_comm` · L366](../core-system/crm/repository.py#L366) Format a communication row.
- [`_row_to_user` · L390](../core-system/crm/repository.py#L390) Format a workspace member.
- [`_row_to_activity` · L404](../core-system/crm/repository.py#L404) Format a recorded activity.
- [`_record_activity` · L418](../core-system/crm/repository.py#L418) Append an activity entry.
- [`use_palette_tokens` · L446](../core-system/crm/repository.py#L446) Once, at the release that moved the UI to palette tokens: rename the hex colour classes that older versions stored for avatars and badges, which the UI no longer generates. Teal and amber keep their colour; anything else becomes plum.
- [`list_services` · L470](../core-system/crm/repository.py#L470) Load the service catalog.
- [`_service_fee` · L495](../core-system/crm/repository.py#L495) Read and validate the service fee.
- [`_service_type_fields` · L499](../core-system/crm/repository.py#L499) Prepare service type fields.
- [`_snapshot_service_checklist` · L522](../core-system/crm/repository.py#L522) Preserve the engagement’s service checklist.
- [`save_service_type` · L531](../core-system/crm/repository.py#L531) Create or update a service type.
- [`get_bootstrap` · L565](../core-system/crm/repository.py#L565) Load the base workspace records.
- [`list_activity_history` · L688](../core-system/crm/repository.py#L688) Read a page of activity history.
- [`list_clients` · L706](../core-system/crm/repository.py#L706) List company records.
- [`has_unique_staff_name` · L713](../core-system/crm/repository.py#L713) Check whether assignment by staff name is unambiguous.
- [`create_client` · L721](../core-system/crm/repository.py#L721) Add a client. With start_service (the form always) it also starts the initial service and its checklist.
- [`update_client` · L831](../core-system/crm/repository.py#L831) Update company details and log activity.
- [`apply_client_update` · L864](../core-system/crm/repository.py#L864) Write client fields inside the caller's transaction and carry a new company name to its records.
- [`create_engagement` · L895](../core-system/crm/repository.py#L895) Assign a service. Without stamp_completion, a service added as Completed stays out of Ready to bill.
- [`update_engagement` · L978](../core-system/crm/repository.py#L978) Edit an existing service engagement.
- [`_engagement_owners` · L1020](../core-system/crm/repository.py#L1020) Resolve the agents for an engagement.
- [`_owner_names` · L1032](../core-system/crm/repository.py#L1032) Validate an owner list: active staff names, or names that already own the record.
- [`_stamp_completion` · L1057](../core-system/crm/repository.py#L1057) Marks a new completion of a service. Each completion can be billed once.
- [`_alert_service` · L1063](../core-system/crm/repository.py#L1063) Tell the client their service moved on, and billing staff when it is finished.
- [`_lock_engagement` · L1073](../core-system/crm/repository.py#L1073) Lock a service record for a consistent update.
- [`_saved_stages` · L1077](../core-system/crm/repository.py#L1077) Read saved milestone values.
- [`_engagement_stages` · L1081](../core-system/crm/repository.py#L1081) Assemble the engagement timeline.
- [`_save_stage` · L1085](../core-system/crm/repository.py#L1085) Store a milestone.
- [`_optional_iso_date` · L1097](../core-system/crm/repository.py#L1097) Validate an optional ISO date.
- [`update_engagement_progress` · L1109](../core-system/crm/repository.py#L1109) Update engagement milestone progress.
- [`_attachment` · L1151](../core-system/crm/repository.py#L1151) The file a request names: uploadId from POST /api/uploads, or small base64 fileData.
- [`_store_attachment` · L1176](../core-system/crm/repository.py#L1176) Save a document attachment.
- [`get_attachment` · L1194](../core-system/crm/repository.py#L1194) Retrieve the checklist file.
- [`create_document` · L1203](../core-system/crm/repository.py#L1203) Add a document checklist entry.
- [`update_document` · L1246](../core-system/crm/repository.py#L1246) Review or update a document and its file.
- [`submit_customer_document` · L1305](../core-system/crm/repository.py#L1305) Store a file a portal customer uploaded for one of their checklist items.
- [`_fee_value` · L1352](../core-system/crm/repository.py#L1352) Reads an engagement fee such as "$1,200" or "450.50"; anything else counts as no fee.
- [`create_task` · L1361](../core-system/crm/repository.py#L1361) Create a task.
- [`_alert_task` · L1403](../core-system/crm/repository.py#L1403) Notify the relevant task owner.
- [`update_task` · L1409](../core-system/crm/repository.py#L1409) Update task fields, enforcing assignment where required.
- [`create_communication` · L1466](../core-system/crm/repository.py#L1466) Log a new interaction.
- [`update_communication` · L1525](../core-system/crm/repository.py#L1525) Complete a follow-up or update its reminder.
- [`_completion_label` · L1547](../core-system/crm/repository.py#L1547) Label the completed work.
- [`_unbilled_services` · L1554](../core-system/crm/repository.py#L1554) Completed services whose latest completion is not on a live invoice line yet.
- [`_line_amount` · L1587](../core-system/crm/repository.py#L1587) Calculate a charge amount.
- [`_invoice_lines` · L1595](../core-system/crm/repository.py#L1595) The lines of a new bill: completed services of this client, plus optional extra lines.
- [`create_invoice` · L1642](../core-system/crm/repository.py#L1642) Issues a bill. Lines sum to the subtotal; optional VAT (10%) is added on top.
- [`_alert_invoice` · L1691](../core-system/crm/repository.py#L1691) Queue a billing notification.
- [`issue_invoice` · L1695](../core-system/crm/repository.py#L1695) Turns a reviewed draft into an unpaid invoice with the next invoice number.
- [`record_payment` · L1734](../core-system/crm/repository.py#L1734) Apply one invoice payment.
- [`_oldest_due_first` · L1827](../core-system/crm/repository.py#L1827) Order invoices by due date.
- [`record_client_payment` · L1832](../core-system/crm/repository.py#L1832) Record one payment across a company's open invoices, oldest due date first.
- [`record_signed_documents` · L1894](../core-system/crm/repository.py#L1894) Note in History each invoice and receipt someone signed as a PDF.
- [`create_invitation` · L1902](../core-system/crm/repository.py#L1902) Prepare a member invitation.
- [`_make_invitation` · L1938](../core-system/crm/repository.py#L1938) Generate an activation invitation.
- [`renew_invitation` · L1950](../core-system/crm/repository.py#L1950) Replace an existing invitation.
- [`accept_invitation` · L1959](../core-system/crm/repository.py#L1959) Activate an invited member and establish a session.
- [`authenticate_user` · L1977](../core-system/crm/repository.py#L1977) Check credentials and establish a session.
- [`_signed_in` · L1998](../core-system/crm/repository.py#L1998) Store the authenticated session.
- [`_profile_photo` · L2018](../core-system/crm/repository.py#L2018) Validate an account image.
- [`update_client_logo` · L2022](../core-system/crm/repository.py#L2022) Set or remove a client's logo and note it in the activity log.
- [`_settings` · L2036](../core-system/crm/repository.py#L2036) Read saved account preferences.
- [`user_with_settings` · L2050](../core-system/crm/repository.py#L2050) Combine account and preference data.
- [`update_own_settings` · L2058](../core-system/crm/repository.py#L2058) Update the signed-in user’s profile or preferences.
- [`_valid_account_email` · L2139](../core-system/crm/repository.py#L2139) Check account email format.
- [`session_user` · L2143](../core-system/crm/repository.py#L2143) Resolve the account associated with a session.
- [`delete_session` · L2154](../core-system/crm/repository.py#L2154) End a session.
- [`create_reservation` · L2159](../core-system/crm/repository.py#L2159) Save a public booking.
- [`_reservation_row` · L2229](../core-system/crm/repository.py#L2229) Format consultation details.
- [`_reservations` · L2254](../core-system/crm/repository.py#L2254) Query booking records.
- [`list_reservations` · L2269](../core-system/crm/repository.py#L2269) List consultations.
- [`company_admin` · L2274](../core-system/crm/repository.py#L2274) The company admin: the portal login linked to the company's primary contact, or None.
- [`is_company_admin` · L2290](../core-system/crm/repository.py#L2290) Check which account administers the company.
- [`customer_client_id` · L2296](../core-system/crm/repository.py#L2296) Resolve the account’s linked company.
- [`list_customer_files` · L2305](../core-system/crm/repository.py#L2305) Every file the company's portal users uploaded (see customer_files).
- [`customer_files` · L2311](../core-system/crm/repository.py#L2311) Every file the company's portal users uploaded: checklist documents and message attachments.
- [`_upload_sort_key` · L2359](../core-system/crm/repository.py#L2359) Normalize file dates for ordering.
- [`get_customer_file` · L2364](../core-system/crm/repository.py#L2364) Retrieve a company file by source.
- [`get_customer_workspace` · L2384](../core-system/crm/repository.py#L2384) Build the portal workspace for one company.
- [`update_reservation` · L2468](../core-system/crm/repository.py#L2468) Validate scheduling, status and conversion edits.
- [`update_user` · L2507](../core-system/crm/repository.py#L2507) Change role, assignments or access status.

### core-system/crm/secret_files.py

- [`secret_path` · L10](../core-system/crm/secret_files.py#L10) The file named by the environment variable, else the user's state directory.
- [`read_secret` · L18](../core-system/crm/secret_files.py#L18) Read protected configuration from storage.
- [`store_secret` · L35](../core-system/crm/secret_files.py#L35) Save protected configuration.
- [`remove_secret` · L54](../core-system/crm/secret_files.py#L54) Remove a stored credential.

### core-system/crm/service_requests.py

- [`_timestamp` · L20](../core-system/crm/service_requests.py#L20) Timestamp a service request.
- [`_row` · L24](../core-system/crm/service_requests.py#L24) Format one service request.
- [`_select` · L42](../core-system/crm/service_requests.py#L42) Select request details.
- [`list_requests` · L50](../core-system/crm/service_requests.py#L50) Every request for staff, or one company's requests for its portal.
- [`_text` · L57](../core-system/crm/service_requests.py#L57) Validate request text.
- [`submit` · L68](../core-system/crm/service_requests.py#L68) Submit a new company service request.
- [`cancel` · L96](../core-system/crm/service_requests.py#L96) Cancel a waiting request.
- [`find` · L113](../core-system/crm/service_requests.py#L113) Find the selected service request.
- [`decline` · L119](../core-system/crm/service_requests.py#L119) Record a staff rejection.
- [`approve` · L137](../core-system/crm/service_requests.py#L137) Mark a request Approved inside the transaction that creates its engagement.

### core-system/crm/signatures.py

- [`process` · L30](../core-system/crm/signatures.py#L30) A drawn or uploaded signature (base64) as a PNG (base64), cut to its ink. Raises ValueError when blank.
- [`_url` · L48](../core-system/crm/signatures.py#L48) Prepare an image URL for a signature.
- [`_row` · L52](../core-system/crm/signatures.py#L52) Format a saved signature record.
- [`saved` · L56](../core-system/crm/signatures.py#L56) The account's kept signature, or None.
- [`forget` · L63](../core-system/crm/signatures.py#L63) Remove the saved signature.
- [`sign` · L68](../core-system/crm/signatures.py#L68) What to print for payload ({"image"?, "title", "save"}), or None for an unsigned PDF.
- [`printed` · L98](../core-system/crm/signatures.py#L98) The signature block for document_assets/signature.html, in the document's language.

### core-system/crm/stalwart_settings.py

- [`_connection_settings` · L21](../core-system/crm/stalwart_settings.py#L21) Resolve email connection settings.
- [`get_settings` · L30](../core-system/crm/stalwart_settings.py#L30) Read email configuration for administration.
- [`save_settings` · L42](../core-system/crm/stalwart_settings.py#L42) Store email settings.
- [`clear_settings` · L63](../core-system/crm/stalwart_settings.py#L63) Remove saved mail configuration.
- [`ready` · L69](../core-system/crm/stalwart_settings.py#L69) Check whether email is configured.
- [`_smtp_session` · L75](../core-system/crm/stalwart_settings.py#L75) Open an SMTP session.
- [`_server` · L87](../core-system/crm/stalwart_settings.py#L87) Validate the server environment and return host, port, security, and TLS context.
- [`check_connection` · L108](../core-system/crm/stalwart_settings.py#L108) Test the configured connection.
- [`sending_config` · L131](../core-system/crm/stalwart_settings.py#L131) Return what is needed to send, or explain which setting is missing.
- [`__init__` · L152](../core-system/crm/stalwart_settings.py#L152) Initialize a mail sender.
- [`_open` · L157](../core-system/crm/stalwart_settings.py#L157) Establish the delivery session.
- [`close` · L178](../core-system/crm/stalwart_settings.py#L178) Release the mail session.
- [`send` · L186](../core-system/crm/stalwart_settings.py#L186) Send an email.
- [`sender` · L211](../core-system/crm/stalwart_settings.py#L211) Build the configured sender.

### core-system/crm/tax_calendar.py

- [`list_deadlines` · L8](../core-system/crm/tax_calendar.py#L8) Read the stored government tax deadlines.
- [`replace_deadlines` · L26](../core-system/crm/tax_calendar.py#L26) Publish one complete snapshot. A failed transaction leaves the previous one readable.

### core-system/crm/telegram.py

- [`_token_path` · L19](../core-system/crm/telegram.py#L19) Locate the bot’s credential file.
- [`_saved_token` · L23](../core-system/crm/telegram.py#L23) Read a saved bot credential.
- [`_environment_token` · L27](../core-system/crm/telegram.py#L27) Read the configured fallback credential.
- [`get_settings` · L31](../core-system/crm/telegram.py#L31) Report bot settings.
- [`_store_token` · L36](../core-system/crm/telegram.py#L36) Persist the configured bot token.
- [`save_token` · L40](../core-system/crm/telegram.py#L40) Validate and save bot configuration.
- [`clear_token` · L52](../core-system/crm/telegram.py#L52) Remove the saved bot token.
- [`check_connection` · L57](../core-system/crm/telegram.py#L57) Test the bot connection.
- [`_verify` · L64](../core-system/crm/telegram.py#L64) Validate bot identity.
- [`__init__` · L103](../core-system/crm/telegram.py#L103) Represent a Telegram provider failure.
- [`current_token` · L109](../core-system/crm/telegram.py#L109) The saved token, or the environment fallback, when it has a valid format.
- [`_parse` · L115](../core-system/crm/telegram.py#L115) Decode a bounded provider response.
- [`call` · L124](../core-system/crm/telegram.py#L124) Call one Bot API method and return its result. The token never leaves this function.
- [`_utf16_length` · L151](../core-system/crm/telegram.py#L151) Measure text in Telegram’s message units.
- [`message_chunks` · L155](../core-system/crm/telegram.py#L155) Split text at line or word breaks into parts within Telegram's 4096 UTF-16 unit limit.
- [`send_message` · L174](../core-system/crm/telegram.py#L174) Send a message to an opted-in chat. Returns "sent", "blocked" (the person stopped the bot) or "failed". Raises TelegramError("unauthorized") when the bot token stops working.

### core-system/crm/telegram_alerts.py

- [`text` · L70](../core-system/crm/telegram_alerts.py#L70) Translate a notification from its event details.
- [`_date` · L77](../core-system/crm/telegram_alerts.py#L77) Localize a date.
- [`_queue` · L90](../core-system/crm/telegram_alerts.py#L90) Enqueue alerts for chosen users.
- [`staff` · L103](../core-system/crm/telegram_alerts.py#L103) Everyone on the team who has permission and sees the client, except actor (a name).
- [`colleague` · L126](../core-system/crm/telegram_alerts.py#L126) The team member a record is assigned to. Records keep only the name, so it must be one person's.
- [`person` · L137](../core-system/crm/telegram_alerts.py#L137) Queue an alert for a specific person.
- [`company` · L143](../core-system/crm/telegram_alerts.py#L143) The client's portal accounts.
- [`seen` · L153](../core-system/crm/telegram_alerts.py#L153) The person has the conversation open, so a notification still waiting is not needed.
- [`waiting` · L159](../core-system/crm/telegram_alerts.py#L159) Check for pending alerts.
- [`_hash` · L166](../core-system/crm/telegram_alerts.py#L166) Prepare a link-token lookup.
- [`settings` · L170](../core-system/crm/telegram_alerts.py#L170) Read personal notification settings.
- [`connect_link` · L182](../core-system/crm/telegram_alerts.py#L182) A link that connects whoever opens it to this account's notifications: once, for 15 minutes.
- [`attach` · L197](../core-system/crm/telegram_alerts.py#L197) Send this account's notifications to this chat, and no other account's.
- [`start_for_linked_accounts` · L207](../core-system/crm/telegram_alerts.py#L207) Start alerts for already connected accounts.
- [`accept_link` · L213](../core-system/crm/telegram_alerts.py#L213) Connect a chat that pressed Start on a link from Settings. Returns the reply, or None for any other link.
- [`detach` · L226](../core-system/crm/telegram_alerts.py#L226) Forget the account's chat (only if it is chat_id, when given). The on/off choice is kept.
- [`disconnect` · L235](../core-system/crm/telegram_alerts.py#L235) Disconnect notifications.
- [`_language` · L241](../core-system/crm/telegram_alerts.py#L241) Determine the recipient’s language.
- [`set_enabled` · L246](../core-system/crm/telegram_alerts.py#L246) Turn notification topics on or off.
- [`chat_account` · L272](../core-system/crm/telegram_alerts.py#L272) The account whose notifications go to this chat: id, role, enabled, language. Or None.
- [`switch_chat` · L281](../core-system/crm/telegram_alerts.py#L281) /start and /stop in the bot, and a person blocking it.
- [`_claim` · L290](../core-system/crm/telegram_alerts.py#L290) Take the notifications that are due. A claimed one comes back after a while (2, 8, 18, 32 minutes) unless it is finished, so a failed or interrupted send is tried again.
- [`_finish` · L317](../core-system/crm/telegram_alerts.py#L317) Finalize a queued alert.
- [`_message` · L322](../core-system/crm/telegram_alerts.py#L322) Prepare the outgoing notification.
- [`deliver_due` · L331](../core-system/crm/telegram_alerts.py#L331) Send what is due. Returns how many were sent; raises TelegramError when the bot itself cannot send now.
- [`run_forever` · L365](../core-system/crm/telegram_alerts.py#L365) Send queued notifications. Several copies may run: each notification is claimed by one.

### core-system/crm/telegram_app.py

- [`verify_init_data` · L20](../core-system/crm/telegram_app.py#L20) Return the Telegram user from launch data signed with the bot token, or raise ValueError. See https://core.telegram.org/bots/webapps#validating-data-received-via-the-mini-app.
- [`sign_in` · L54](../core-system/crm/telegram_app.py#L54) Start a session for the CRM account linked to this Telegram account. Returns (user, token), or (None, telegram_user) when the account is not linked yet.
- [`link` · L68](../core-system/crm/telegram_app.py#L68) Check the CRM password, then link this Telegram account to that CRM account. A CRM account has at most one Telegram account and the reverse. Returns (user, token) or None.
- [`unlink` · L86](../core-system/crm/telegram_app.py#L86) Disconnect a Telegram account.
- [`_saved_url` · L93](../core-system/crm/telegram_app.py#L93) Read the saved Mini App address.
- [`app_url` · L99](../core-system/crm/telegram_app.py#L99) Resolve the configured app URL.
- [`get_settings` · L103](../core-system/crm/telegram_app.py#L103) Read Mini App configuration.
- [`_public_url` · L113](../core-system/crm/telegram_app.py#L113) Validate the public web address.
- [`_menu_button` · L132](../core-system/crm/telegram_app.py#L132) Configure the bot’s launch button.
- [`save_settings` · L143](../core-system/crm/telegram_app.py#L143) Save the Mini App configuration.
- [`clear_settings` · L157](../core-system/crm/telegram_app.py#L157) Remove the saved Mini App configuration.

### core-system/crm/telegram_bot.py

- [`_now` · L63](../core-system/crm/telegram_bot.py#L63) Timestamp a bot event.
- [`_state` · L67](../core-system/crm/telegram_bot.py#L67) Read bot polling state.
- [`_sender_fields` · L71](../core-system/crm/telegram_bot.py#L71) Extract subscriber identity fields.
- [`_upsert_subscriber` · L83](../core-system/crm/telegram_bot.py#L83) Insert or refresh a subscriber.
- [`_link` · L102](../core-system/crm/telegram_bot.py#L102) Link a chat to one contact. A contact has at most one linked chat.
- [`mark_stopped` · L116](../core-system/crm/telegram_bot.py#L116) Stop delivery to a chat after /stop, a block, or a send that Telegram refused.
- [`stop` · L118](../core-system/crm/telegram_bot.py#L118) Record an opt-out.
- [`_claimable` · L138](../core-system/crm/telegram_bot.py#L138) Automatic matching never takes a contact away from someone else's active chat.
- [`_contact_by_invite` · L146](../core-system/crm/telegram_bot.py#L146) Invite links work once, so a forwarded link cannot take over a contact later.
- [`_contact_exists` · L155](../core-system/crm/telegram_bot.py#L155) Check for a current contact.
- [`_unique` · L160](../core-system/crm/telegram_bot.py#L160) Resolve only an unambiguous match.
- [`_contact_by_username` · L165](../core-system/crm/telegram_bot.py#L165) Find a contact by Telegram username.
- [`_contact_by_phone` · L174](../core-system/crm/telegram_bot.py#L174) Find a contact by phone.
- [`_contact_name` · L188](../core-system/crm/telegram_bot.py#L188) Read a contact name.
- [`_handle_message` · L195](../core-system/crm/telegram_bot.py#L195) Process a private bot message.
- [`_handle_membership` · L257](../core-system/crm/telegram_bot.py#L257) Handle a bot membership update.
- [`process_updates` · L264](../core-system/crm/telegram_bot.py#L264) Apply Bot API updates and return the replies to send once the transaction commits.
- [`remember_bot` · L275](../core-system/crm/telegram_bot.py#L275) Record the bot's identity. A different bot starts reading updates from the beginning.
- [`forget_bot` · L289](../core-system/crm/telegram_bot.py#L289) Clear state for a removed bot.
- [`_record_error` · L296](../core-system/crm/telegram_bot.py#L296) Record a bot connection failure.
- [`_identify` · L304](../core-system/crm/telegram_bot.py#L304) Identify the connected bot.
- [`_bot_id` · L313](../core-system/crm/telegram_bot.py#L313) A bot token starts with the bot's numeric ID.
- [`sync_once` · L318](../core-system/crm/telegram_bot.py#L318) Read and apply one batch of updates. Returns the number of updates applied.
- [`_session_lock` · L359](../core-system/crm/telegram_bot.py#L359) Hold a session advisory lock on a dedicated connection. Yields whether it was acquired.
- [`sync_if_idle` · L371](../core-system/crm/telegram_bot.py#L371) Apply waiting updates now unless the polling worker is already reading them.
- [`campaign_send_lock` · L386](../core-system/crm/telegram_bot.py#L386) Prevent two sends of the same campaign from running at once.
- [`run_forever` · L393](../core-system/crm/telegram_bot.py#L393) Long-poll Telegram for /start messages. Several copies may run; only one polls.
- [`chat_ids_for` · L427](../core-system/crm/telegram_bot.py#L427) Map contact IDs to the chat each one can receive messages in.
- [`_visible_contacts` · L451](../core-system/crm/telegram_bot.py#L451) Find contacts visible to the caller.
- [`status` · L457](../core-system/crm/telegram_bot.py#L457) Report subscriber and listener status.
- [`read` · L458](../core-system/crm/telegram_bot.py#L458) Read status with the supplied connection.
- [`list_subscribers` · L477](../core-system/crm/telegram_bot.py#L477) List visible subscribers.
- [`link_subscriber` · L500](../core-system/crm/telegram_bot.py#L500) Match a subscriber to a CRM contact.
- [`bot_username` · L518](../core-system/crm/telegram_bot.py#L518) The bot's username for t.me links, asked from Telegram when it is not known yet.
- [`invite_link` · L537](../core-system/crm/telegram_bot.py#L537) Create a bot enrollment invitation.
- [`_invite_token` · L550](../core-system/crm/telegram_bot.py#L550) The contact's unused invite token, or a new one. Each contact has at most one.
- [`booking_link` · L564](../core-system/crm/telegram_bot.py#L564) A Start link for someone who just booked a consultation, so updates can reach them on Telegram.

### core-system/crm/telegram_chat.py

- [`receive` · L7](../core-system/crm/telegram_chat.py#L7) Store once in the same transaction as the bot's polling offset.
- [`_subscribers` · L29](../core-system/crm/telegram_chat.py#L29) Load subscribers within company scope.
- [`_message` · L44](../core-system/crm/telegram_chat.py#L44) Format a Telegram conversation message.
- [`inbox` · L49](../core-system/crm/telegram_chat.py#L49) List conversations and read the selected chat.
- [`send` · L86](../core-system/crm/telegram_chat.py#L86) Deliver a staff reply through the connected bot.

## Operations

### core-system/scripts/create_admin.py

- [`main` · L11](../core-system/scripts/create_admin.py#L11) Create an administrator from the command line.

### core-system/scripts/sync_tax_deadlines.py

- [`clean_text` · L20](../core-system/scripts/sync_tax_deadlines.py#L20) Clean text from the deadline source.
- [`__init__` · L27](../core-system/scripts/sync_tax_deadlines.py#L27) Initialize the calendar page parser.
- [`handle_starttag` · L37](../core-system/scripts/sync_tax_deadlines.py#L37) Recognize a new HTML element.
- [`handle_data` · L55](../core-system/scripts/sync_tax_deadlines.py#L55) Collect deadline text.
- [`handle_endtag` · L59](../core-system/scripts/sync_tax_deadlines.py#L59) Finish a parsed element.
- [`redirect_request` · L75](../core-system/scripts/sync_tax_deadlines.py#L75) Handle source site redirection.
- [`fetch_page` · L81](../core-system/scripts/sync_tax_deadlines.py#L81) Retrieve the next published page.
- [`parse_page` · L90](../core-system/scripts/sync_tax_deadlines.py#L90) Extract a page of deadlines.
- [`scrape` · L107](../core-system/scripts/sync_tax_deadlines.py#L107) Collect dates across published pages.
- [`main` · L134](../core-system/scripts/sync_tax_deadlines.py#L134) Run a single or scheduled calendar synchronization.

### core-system/scripts/telegram_bot.py

- [`main` · L15](../core-system/scripts/telegram_bot.py#L15) Start the long-running Telegram worker.

### ui/scripts/subset-chinese-font.py

- [`chinese` · L26](../ui/scripts/subset-chinese-font.py#L26) Collect Chinese characters needed by the interface.
- [`main` · L30](../ui/scripts/subset-chinese-font.py#L30) Build the reduced Chinese font.

### install.sh

- [`usage` · L24](../install.sh#L24) Show installation options.
- [`say` · L34](../install.sh#L34) Print installation progress.
- [`note` · L35](../install.sh#L35) Print an installation note.
- [`die` · L36](../install.sh#L36) Stop with an explanatory error.
- [`cleanup` · L38](../install.sh#L38) Clean temporary installer resources.
- [`managed` · L54](../install.sh#L54) Check for a managed installation.
- [`load_settings` · L59](../install.sh#L59) Read existing settings.
- [`random_password` · L77](../install.sh#L77) Generate a new password.
- [`is_port` · L79](../install.sh#L79) Validate a network port.
- [`is_name` · L80](../install.sh#L80) Validate a database identifier.
- [`is_path` · L81](../install.sh#L81) Require an absolute path.
- [`is_host` · L82](../install.sh#L82) Validate a host value.
- [`is_flag` · L83](../install.sh#L83) Accept a binary option.
- [`is_secure` · L84](../install.sh#L84) Validate the mail transport mode.
- [`is_line` · L85](../install.sh#L85) Require single-line input.
- [`is_ipv4` · L86](../install.sh#L86) Validate a numeric IP address.
- [`is_password` · L94](../install.sh#L94) Check password input.
- [`port_busy` · L99](../install.sh#L99) Test whether a local port is occupied.
- [`ask` · L102](../install.sh#L102) Prompt for a setting.
- [`ask_port` · L112](../install.sh#L112) Request a port.
- [`ask_password` · L123](../install.sh#L123) Prompt privately for a password.
- [`ask_secret` · L136](../install.sh#L136) Read a protected setting.
- [`confirm` · L144](../install.sh#L144) Confirm an installation choice.
- [`ask_settings` · L154](../install.sh#L154) Collect deployment configuration.
- [`check_settings` · L185](../install.sh#L185) Validate all settings.
- [`write_settings` · L207](../install.sh#L207) Write the environment file.
- [`put` · L210](../install.sh#L210) Write one configuration entry.
- [`detect_system` · L242](../install.sh#L242) Identify the host distribution.
- [`install_packages` · L259](../install.sh#L259) Install system dependencies.
- [`as_user` · L308](../install.sh#L308) Run a command as a service account.
- [`make_folders` · L313](../install.sh#L313) Create installation and storage directories.
- [`setup_database` · L325](../install.sh#L325) Prepare PostgreSQL.
- [`fetch_source` · L371](../install.sh#L371) Retrieve the application source.
- [`node_ready` · L388](../install.sh#L388) Check the installed Node runtime.
- [`fetch_node` · L395](../install.sh#L395) Obtain a compatible Node runtime.
- [`build_release` · L410](../install.sh#L410) Build the release.
- [`install_command` · L428](../install.sh#L428) Install the management command.
- [`usage` · L437](../install.sh#L437) Show management command options.
- [`load_env` · L449](../install.sh#L449) Read the runtime environment.
- [`enter_api` · L464](../install.sh#L464) Enter the API application environment.
- [`run_redis` · L469](../install.sh#L469) Launch the cache.
- [`run_ui` · L482](../install.sh#L482) Launch the UI server.
- [`manage` · L515](../install.sh#L515) Dispatch service management commands.
- [`add_service` · L553](../install.sh#L553) Create a service definition.
- [`depend` · L567](../install.sh#L567) Declare a service dependency.
- [`switch_service` · L596](../install.sh#L596) Enable or disable a service.
- [`show_logs` · L613](../install.sh#L613) Read service logs.
- [`start_services` · L617](../install.sh#L617) Start configured services.
- [`remove_old_releases` · L641](../install.sh#L641) Retain current and previous releases.
- [`create_admin` · L645](../install.sh#L645) Create the initial administrator.
- [`main` · L665](../install.sh#L665) Execute the installer.

## Tests

### core-system/tests/test_billing_allocations.py

- [`bill` · L8](../core-system/tests/test_billing_allocations.py#L8) Build a sample invoice for payment checks.
- [`test_smallest_first_leaves_only_remaining_services` · L17](../core-system/tests/test_billing_allocations.py#L17) Test scenario • smallest first leaves only remaining services.
- [`test_receipts_keep_their_original_allocation_after_later_payments` · L25](../core-system/tests/test_billing_allocations.py#L25) Test scenario • receipts keep their original allocation after later payments.
- [`test_ties_use_original_line_order_and_keep_legacy_opening_credit` · L32](../core-system/tests/test_billing_allocations.py#L32) Test scenario • ties use original line order and keep legacy opening credit.
- [`test_vat_remainders_and_payments_reconcile_in_whole_cents` · L37](../core-system/tests/test_billing_allocations.py#L37) Test scenario • vat remainders and payments reconcile in whole cents.
- [`test_invalid_totals_and_overpaid_ledger_are_rejected` · L48](../core-system/tests/test_billing_allocations.py#L48) Test scenario • invalid totals and overpaid ledger are rejected.

### core-system/tests/test_project_names.py

- [`test_helot_environment_values_take_priority_including_empty_values` · L15](../core-system/tests/test_project_names.py#L15) Test scenario • helot environment values take priority including empty values.
- [`test_previous_database_environment_remains_readable` · L25](../core-system/tests/test_project_names.py#L25) Test scenario • previous database environment remains readable.
- [`test_secret_files_survive_the_default_state_directory_rename` · L33](../core-system/tests/test_project_names.py#L33) Test scenario • secret files survive the default state directory rename.

### core-system/tests/test_tax_deadlines.py

- [`page_html` · L7](../core-system/tests/test_tax_deadlines.py#L7) Build sample government calendar HTML.
- [`test_keep_published_dates_and_ignore_disabled_pagination` · L21](../core-system/tests/test_tax_deadlines.py#L21) Test scenario • keep published dates and ignore disabled pagination.
- [`test_repeated_page_stops_import` · L30](../core-system/tests/test_tax_deadlines.py#L30) Test scenario • repeated page stops import.

### core-system/tests/test_workspace_flows.py

- [`setUpClass` · L27](../core-system/tests/test_workspace_flows.py#L27) Set up an isolated database schema for the test class.
- [`drop_schema` · L36](../core-system/tests/test_workspace_flows.py#L36) Remove the temporary database schema.
- [`api` · L55](../core-system/tests/test_workspace_flows.py#L55) Dispatch a test request and check the expected status.
- [`login` · L66](../core-system/tests/test_workspace_flows.py#L66) Sign in a test user or simulate SMTP authentication.
- [`test_telegram_chat_private_replies_scope_retries_and_stop` · L69](../core-system/tests/test_workspace_flows.py#L69) Test scenario • Telegram chat private replies scope retries and stop.
- [`update` · L78](../core-system/tests/test_workspace_flows.py#L78) Build a simulated Telegram update.
- [`test_stored_colours_are_palette_tokens` · L110](../core-system/tests/test_workspace_flows.py#L110) Test scenario • stored colours are palette tokens.
- [`test_project_cookie_rename_preserves_previous_sessions` · L141](../core-system/tests/test_workspace_flows.py#L141) Test scenario • project cookie rename preserves previous sessions.
- [`test_contact_email_composer_is_scoped_and_prevents_duplicate_sends` · L151](../core-system/tests/test_workspace_flows.py#L151) Test scenario • contact email composer is scoped and prevents duplicate sends.
- [`test_contact_email_uncertain_delivery_is_not_resent` · L191](../core-system/tests/test_workspace_flows.py#L191) Test scenario • contact email uncertain delivery is not resent.
- [`test_contact_telegram_composer_requires_active_subscription` · L215](../core-system/tests/test_workspace_flows.py#L215) Test scenario • contact Telegram composer requires active subscription.
- [`document_html` · L244](../core-system/tests/test_workspace_flows.py#L244) The HTML an invoice or receipt PDF is printed from; text cannot simply be read back from a PDF.
- [`assertPdf` · L250](../core-system/tests/test_workspace_flows.py#L250) Check the downloaded PDF and filename.
- [`customer` · L254](../core-system/tests/test_workspace_flows.py#L254) Create an invited portal member for tests.
- [`company_admin` · L260](../core-system/tests/test_workspace_flows.py#L260) A portal login that staff make the company's primary contact, which makes it the company admin.
- [`test_completed_task_reports_are_explicit_and_company_scoped` · L268](../core-system/tests/test_workspace_flows.py#L268) Test scenario • completed task reports are explicit and company scoped.
- [`test_portal_invoices_preview_payments_and_receipts_are_scoped_and_idempotent` · L302](../core-system/tests/test_workspace_flows.py#L302) Test scenario • portal invoices preview payments and receipts are scoped and idempotent.
- [`test_health_reflects_database_readiness_even_when_cache_is_unavailable` · L349](../core-system/tests/test_workspace_flows.py#L349) Test scenario • health reflects database readiness even when cache is unavailable.
- [`stalled_probe` · L364](../core-system/tests/test_workspace_flows.py#L364) Simulate a delayed database health check.
- [`test_customer_workspace_progress_and_files_stay_company_scoped` · L378](../core-system/tests/test_workspace_flows.py#L378) Test scenario • customer workspace progress and files stay company scoped.
- [`test_customer_uploads_required_documents_for_staff_review` · L434](../core-system/tests/test_workspace_flows.py#L434) Test scenario • customer uploads required documents for staff review.
- [`test_passwords_need_at_least_eight_characters` · L493](../core-system/tests/test_workspace_flows.py#L493) Test scenario • passwords need at least eight characters.
- [`test_portal_files_list_only_the_companys_own_uploads` · L504](../core-system/tests/test_workspace_flows.py#L504) Test scenario • portal files list only the companys own uploads.
- [`test_customer_upload_cannot_overwrite_concurrent_staff_verification` · L553](../core-system/tests/test_workspace_flows.py#L553) Test scenario • customer upload cannot overwrite concurrent staff verification.
- [`racing_connection` · L566](../core-system/tests/test_workspace_flows.py#L566) Simulate concurrent database work.
- [`__getattr__` · L569](../core-system/tests/test_workspace_flows.py#L569) Forward attributes to the underlying test connection.
- [`execute` · L572](../core-system/tests/test_workspace_flows.py#L572) Intercept a statement during the concurrency test.
- [`test_chat_replies_and_saved_drafts_stay_with_their_conversation` · L592](../core-system/tests/test_workspace_flows.py#L592) Test scenario • chat replies and saved drafts stay with their conversation.
- [`test_agent_can_update_assigned_progress_and_tasks_within_scope` · L651](../core-system/tests/test_workspace_flows.py#L651) Test scenario • agent can update assigned progress and tasks within scope.
- [`test_internal_chat_keeps_messages_and_files_between_staff_participants` · L682](../core-system/tests/test_workspace_flows.py#L682) Test scenario • internal chat keeps messages and files between staff participants.
- [`test_conversations_end_and_new_chats_start_fresh` · L737](../core-system/tests/test_workspace_flows.py#L737) Test scenario • conversations end and new chats start fresh.
- [`upload` · L820](../core-system/tests/test_workspace_flows.py#L820) Exercise the upload endpoint.
- [`test_large_files_stream_to_disk_and_attach_once` · L826](../core-system/tests/test_workspace_flows.py#L826) Test scenario • large files stream to disk and attach once.
- [`test_deleted_records_stay_in_the_database_but_leave_every_view` · L879](../core-system/tests/test_workspace_flows.py#L879) Test scenario • deleted records stay in the database but leave every view.
- [`stored` · L880](../core-system/tests/test_workspace_flows.py#L880) Inspect persisted attachment data.
- [`test_portal_colleagues_chat_only_within_their_company` · L1012](../core-system/tests/test_workspace_flows.py#L1012) Test scenario • portal colleagues chat only within their company.
- [`new_company` · L1015](../core-system/tests/test_workspace_flows.py#L1015) Prepare a test client company.
- [`test_service_type_edits_apply_to_future_assignments` · L1060](../core-system/tests/test_workspace_flows.py#L1060) Test scenario • service type edits apply to future assignments.
- [`test_service_engagements_keep_several_owners` · L1095](../core-system/tests/test_workspace_flows.py#L1095) Test scenario • service engagements keep several owners.
- [`test_portal_customers_request_services_and_staff_answer` · L1126](../core-system/tests/test_workspace_flows.py#L1126) Test scenario • portal customers request services and staff answer.
- [`test_finance_bills_completed_services_once_with_vat_and_payment_types` · L1185](../core-system/tests/test_workspace_flows.py#L1185) Test scenario • finance bills completed services once with vat and payment types.
- [`test_combined_invoice_partial_payments_clear_services_and_retry_once` · L1284](../core-system/tests/test_workspace_flows.py#L1284) Test scenario • combined invoice partial payments clear services and retry once.
- [`test_receipts_print_as_pdf_and_open_from_a_link_for_30_days` · L1335](../core-system/tests/test_workspace_flows.py#L1335) Test scenario • receipts print as PDF and open from a link for 30 days.
- [`public` · L1347](../core-system/tests/test_workspace_flows.py#L1347) Exercise the public document endpoint.
- [`test_invoices_open_from_a_share_link` · L1554](../core-system/tests/test_workspace_flows.py#L1554) Test scenario • invoices open from a share link.
- [`public` · L1567](../core-system/tests/test_workspace_flows.py#L1567) Exercise the public document endpoint.
- [`test_billing_documents_print_together_and_can_be_signed` · L1658](../core-system/tests/test_workspace_flows.py#L1658) Test scenario • billing documents print together and can be signed.
- [`picture` · L1663](../core-system/tests/test_workspace_flows.py#L1663) Create or retrieve a test image.
- [`pages` · L1671](../core-system/tests/test_workspace_flows.py#L1671) Inspect the pages of a PDF.
- [`test_exported_and_shared_billing_documents_stay_current_in_files` · L1752](../core-system/tests/test_workspace_flows.py#L1752) Test scenario • exported and shared billing documents stay current in files.
- [`picture` · L1758](../core-system/tests/test_workspace_flows.py#L1758) Create or retrieve a test image.
- [`public` · L1765](../core-system/tests/test_workspace_flows.py#L1765) Exercise the public document endpoint.
- [`pay` · L1782](../core-system/tests/test_workspace_flows.py#L1782) Apply a test payment.
- [`printed` · L1847](../core-system/tests/test_workspace_flows.py#L1847) Read a rendered invoice or receipt.
- [`test_exported_tables_print_as_pdf_for_roles_that_export` · L1910](../core-system/tests/test_workspace_flows.py#L1910) Test scenario • exported tables print as PDF for roles that export.
- [`table` · L1921](../core-system/tests/test_workspace_flows.py#L1921) Build sample export table data.
- [`test_one_payment_across_a_companys_open_invoices_pays_oldest_first` · L2021](../core-system/tests/test_workspace_flows.py#L2021) Test scenario • one payment across a companys open invoices pays oldest first.
- [`bill` · L2028](../core-system/tests/test_workspace_flows.py#L2028) Build a sample invoice for payment checks.
- [`test_files_keep_my_files_private_and_share_with_people_roles_and_clients` · L2073](../core-system/tests/test_workspace_flows.py#L2073) Test scenario • files keep my files private and share with people roles and clients.
- [`add_file` · L2081](../core-system/tests/test_workspace_flows.py#L2081) Create a drive item in a test location.
- [`test_client_folders_reach_staff_who_work_with_the_client_and_the_company` · L2243](../core-system/tests/test_workspace_flows.py#L2243) Test scenario • client folders reach staff who work with the client and the company.
- [`add_file` · L2251](../core-system/tests/test_workspace_flows.py#L2251) Create a drive item in a test location.
- [`test_spreadsheet_imports_check_rows_skip_existing_records_and_add_the_rest` · L2376](../core-system/tests/test_workspace_flows.py#L2376) Test scenario • spreadsheet imports check rows skip existing records and add the rest.
- [`rows` · L2383](../core-system/tests/test_workspace_flows.py#L2383) Package numbered import rows.
- [`check` · L2386](../core-system/tests/test_workspace_flows.py#L2386) Preview or commit the test spreadsheet.
- [`by_row` · L2390](../core-system/tests/test_workspace_flows.py#L2390) Index import results by row.
- [`test_management_and_finance_see_distinct_workspace_areas` · L2581](../core-system/tests/test_workspace_flows.py#L2581) Test scenario • management and finance see distinct workspace areas.
- [`test_primary_contact_switch_keeps_person_ids_and_company_scope` · L2601](../core-system/tests/test_workspace_flows.py#L2601) Test scenario • primary contact switch keeps person ids and company scope.
- [`test_client_users_tab_lists_portal_accounts_of_visible_companies` · L2662](../core-system/tests/test_workspace_flows.py#L2662) Test scenario • client users tab lists portal accounts of visible companies.
- [`test_portal_company_details_save_contacts_and_queue_legal_changes` · L2715](../core-system/tests/test_workspace_flows.py#L2715) Test scenario • portal company details save contacts and queue legal changes.
- [`test_profile_pictures_and_company_logos_follow_access` · L2792](../core-system/tests/test_workspace_flows.py#L2792) Test scenario • profile pictures and company logos follow access.
- [`png` · L2796](../core-system/tests/test_workspace_flows.py#L2796) Create an image with specified dimensions and color.
- [`picture` · L2801](../core-system/tests/test_workspace_flows.py#L2801) Create or retrieve a test image.
- [`test_completed_service_can_reopen_one_milestone` · L2863](../core-system/tests/test_workspace_flows.py#L2863) Test scenario • completed service can reopen one milestone.
- [`test_email_campaigns_send_each_recipient_through_stalwart_smtp` · L2874](../core-system/tests/test_workspace_flows.py#L2874) Test scenario • email campaigns send each recipient through stalwart smtp.
- [`__init__` · L2913](../core-system/tests/test_workspace_flows.py#L2913) Initialize the simulated SMTP connection.
- [`__enter__` · L2917](../core-system/tests/test_workspace_flows.py#L2917) Enter the fake mail connection.
- [`__exit__` · L2920](../core-system/tests/test_workspace_flows.py#L2920) End the fake mail connection.
- [`login` · L2923](../core-system/tests/test_workspace_flows.py#L2923) Sign in a test user or simulate SMTP authentication.
- [`send_message` · L2926](../core-system/tests/test_workspace_flows.py#L2926) Capture simulated outgoing mail.
- [`login` · L2957](../core-system/tests/test_workspace_flows.py#L2957) Sign in a test user or simulate SMTP authentication.
- [`test_stalwart_configuration_checks_tls_login_without_sending_mail` · L2969](../core-system/tests/test_workspace_flows.py#L2969) Test scenario • stalwart configuration checks tls login without sending mail.
- [`_telegram_launch` · L3003](../core-system/tests/test_workspace_flows.py#L3003) Prepare test Mini App launch data.
- [`test_telegram_notifications_reach_the_right_people_and_can_be_turned_off` · L3020](../core-system/tests/test_workspace_flows.py#L3020) Test scenario • Telegram notifications reach the right people and can be turned off.
- [`say` · L3037](../core-system/tests/test_workspace_flows.py#L3037) Simulate a message from a test participant.
- [`queued` · L3043](../core-system/tests/test_workspace_flows.py#L3043) What waits, as {who: [kinds]}; clears it.
- [`invoice` · L3129](../core-system/tests/test_workspace_flows.py#L3129) Prepare an invoice notification scenario.
- [`test_telegram_notification_texts_are_complete` · L3204](../core-system/tests/test_workspace_flows.py#L3204) Test scenario • Telegram notification texts are complete.
- [`test_telegram_mini_app_verifies_launch_data_links_accounts_and_signs_in` · L3214](../core-system/tests/test_workspace_flows.py#L3214) Test scenario • Telegram mini app verifies launch data links accounts and signs in.
- [`test_telegram_mini_app_settings_publish_the_menu_button` · L3282](../core-system/tests/test_workspace_flows.py#L3282) Test scenario • Telegram mini app settings publish the menu button.
- [`test_telegram_settings_and_campaign_recipients` · L3319](../core-system/tests/test_workspace_flows.py#L3319) Test scenario • Telegram settings and campaign recipients.
- [`test_telegram_phone_recipients_normalize_and_stay_scoped` · L3366](../core-system/tests/test_workspace_flows.py#L3366) Test scenario • Telegram phone recipients normalize and stay scoped.
- [`test_telegram_campaign_auto_send_requires_chat_id_and_marks_success` · L3414](../core-system/tests/test_workspace_flows.py#L3414) Test scenario • Telegram campaign auto send requires chat id and marks success.
- [`test_telegram_start_links_subscribers_and_campaign_delivers` · L3435](../core-system/tests/test_workspace_flows.py#L3435) Test scenario • Telegram start links subscribers and campaign delivers.
- [`contact` · L3442](../core-system/tests/test_workspace_flows.py#L3442) Create a contact for the provider test.
- [`private` · L3451](../core-system/tests/test_workspace_flows.py#L3451) Simulate an incoming private Telegram message.
- [`fake_call` · L3462](../core-system/tests/test_workspace_flows.py#L3462) Replace the Telegram API with test responses.
- [`_verify_telegram_token_settings` · L3567](../core-system/tests/test_workspace_flows.py#L3567) Check access to the bot configuration.
- [`settings` · L3571](../core-system/tests/test_workspace_flows.py#L3571) Read bot settings in the test context.
- [`test_consultation_updates_reach_the_person_who_booked` · L3607](../core-system/tests/test_workspace_flows.py#L3607) Test scenario • consultation updates reach the person who booked.
- [`restore_bot` · L3620](../core-system/tests/test_workspace_flows.py#L3620) Restore the test bot configuration.
- [`test_consultation_converts_existing_lead_and_records_history` · L3717](../core-system/tests/test_workspace_flows.py#L3717) Test scenario • consultation converts existing lead and records history.
- [`test_consultation_takes_an_optional_telegram_username` · L3739](../core-system/tests/test_workspace_flows.py#L3739) Test scenario • consultation takes an optional Telegram username.
- [`new_company` · L3760](../core-system/tests/test_workspace_flows.py#L3760) Prepare a test client company.
- [`test_company_admin_invites_colleagues_who_join_as_users` · L3767](../core-system/tests/test_workspace_flows.py#L3767) Test scenario • company admin invites colleagues who join as users.
- [`test_existing_companies_keep_their_primary_contact_login_as_admin` · L3855](../core-system/tests/test_workspace_flows.py#L3855) Test scenario • existing companies keep their primary contact login as admin.
- [`unlink` · L3863](../core-system/tests/test_workspace_flows.py#L3863) Exercise Telegram account disconnection.
