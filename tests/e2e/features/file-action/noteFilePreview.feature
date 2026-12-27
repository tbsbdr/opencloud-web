Feature: Preview of files in notes
  As a user
  I want to show and hide the content of a file inside my note
  So that I see as much of it as I need


  Scenario: the image of a file comes back after hiding it
    Given "Admin" creates following user using API
      | id    |
      | Alice |
    And "Alice" uploads the following local file into personal space using API
      | localFile       | to              |
      | textfile.ocnote | textfile.ocnote |
      | testavatar.png  | testavatar.png  |
    And "Alice" logs in
    And "Alice" opens the "files" app
    And "Alice" opens file "textfile.ocnote" via "text-editor" using the context menu

    When "Alice" inserts the file "testavatar.png" from the cloud into the note
    Then "Alice" should see the image of the file "testavatar.png" in the note
    When "Alice" hides the preview of the file "testavatar.png" in the note
    Then "Alice" should not see the image of the file "testavatar.png" in the note
    When "Alice" shows the preview of the file "testavatar.png" in the note
    Then "Alice" should see the image of the file "testavatar.png" in the note
    And "Alice" logs out
