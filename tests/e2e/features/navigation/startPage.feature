Feature: start page
  As a user
  I want to see my latest files right after opening OpenCloud
  So that I can continue where I left off


  Scenario: start page shows recent files
    Given "Admin" creates following user using API
      | id    |
      | Alice |
    And "Alice" logs in
    And "Alice" creates the following resources
      | resource | type   | content |
      | plan.md  | mdFile | plan    |
    When "Alice" opens the start page
    Then "Alice" should see the recent file "plan.md"
    And "Alice" logs out
