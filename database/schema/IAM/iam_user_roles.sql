CREATE TABLE iam_user_roles (
    fk_userid INT NOT NULL,
    fk_roleid INT NOT NULL,
    CONSTRAINT pk_user_roles PRIMARY KEY (fk_userid, fk_roleid),
    CONSTRAINT fk_userid FOREIGN KEY (fk_userid) REFERENCES iam_users (pk_user_id) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT fk_iam_users_roleid FOREIGN KEY (fk_roleid) REFERENCES iam_roles (pk_roleid) ON DELETE CASCADE ON UPDATE CASCADE
);