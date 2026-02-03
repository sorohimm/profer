package entity

type Identity struct {
	TenantID string
	Role     string
}

func DefaultIdentity() *Identity {
	return &Identity{
		TenantID: "default",
		Role:     "admin",
	}
}

func (i *Identity) IsAdmin() bool {
	return i.Role == "admin" || i.Role == "owner"
}

func (i *Identity) IsOwner() bool {
	return i.Role == "owner"
}

func (i *Identity) GetTenantID() string {
	if i.TenantID == "" {
		return "default"
	}
	return i.TenantID
}
